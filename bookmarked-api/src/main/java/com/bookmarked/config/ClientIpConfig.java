package com.bookmarked.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.web.filter.ForwardedHeaderFilter;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Works out the caller's real IP once, before anything else reads it (rate limits, audit
 * log, sessions). X-Forwarded-For can't be trusted as a whole: a client can send its own,
 * and proxies only append to it, so its first entry may be made up. In order:
 * <ol>
 *   <li>{@code CF-Connecting-IP}, when {@code app.client-ip.cloudflare} is on (Cloudflare
 *       sets it itself, so a client can't fake it once Cloudflare is in front);</li>
 *   <li>X-Forwarded-For counted from the right: with {@code app.client-ip.trusted-hops = N}
 *       the client is the N-th entry from the end (the entries after it were added by our
 *       own proxies). 0 keeps the old behaviour, the first entry;</li>
 *   <li>the connection's own address.</li>
 * </ol>
 * The request then shows the result as its only X-Forwarded-For value, so Spring's
 * ForwardedHeaderFilter (registered just after, for X-Forwarded-Proto/Host) reports it as the
 * remote address. What came in is kept in request attributes for the admin "connection check".
 */
@Configuration
public class ClientIpConfig {

    public static final String ORIGINAL_FORWARDED_FOR = ClientIpConfig.class.getName() + ".forwardedFor";
    public static final String ORIGINAL_REMOTE_ADDR = ClientIpConfig.class.getName() + ".remoteAddr";
    public static final String ORIGINAL_CF_IP = ClientIpConfig.class.getName() + ".cfConnectingIp";

    private static final Pattern IP = Pattern.compile("^[0-9a-fA-F:.]{2,45}$");

    @Bean
    FilterRegistrationBean<OncePerRequestFilter> clientIpFilter(
            @Value("${app.client-ip.trusted-hops:0}") int trustedHops,
            @Value("${app.client-ip.cloudflare:false}") boolean cloudflare) {
        FilterRegistrationBean<OncePerRequestFilter> bean = new FilterRegistrationBean<>(new OncePerRequestFilter() {
            @Override
            protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                    throws ServletException, IOException {
                String forwarded = joined(request.getHeaders("X-Forwarded-For"));
                String cf = request.getHeader("CF-Connecting-IP");
                request.setAttribute(ORIGINAL_FORWARDED_FOR, forwarded);
                request.setAttribute(ORIGINAL_REMOTE_ADDR, request.getRemoteAddr());
                request.setAttribute(ORIGINAL_CF_IP, cf);
                String ip = resolve(cloudflare ? cf : null, forwarded, request.getRemoteAddr(), trustedHops);
                chain.doFilter(new OneForwardedFor(request, ip), response);
            }
        });
        bean.setOrder(Ordered.HIGHEST_PRECEDENCE);
        return bean;
    }

    /** Spring's own filter for X-Forwarded-Proto/Host (server.forward-headers-strategy is none). */
    @Bean
    FilterRegistrationBean<ForwardedHeaderFilter> forwardedHeaderFilter() {
        FilterRegistrationBean<ForwardedHeaderFilter> bean = new FilterRegistrationBean<>(new ForwardedHeaderFilter());
        bean.setOrder(Ordered.HIGHEST_PRECEDENCE + 1);
        return bean;
    }

    /** The caller's IP from the Cloudflare header, X-Forwarded-For (counted from the right) or the socket. */
    public static String resolve(String cloudflareIp, String forwardedFor, String remoteAddr, int trustedHops) {
        if (valid(cloudflareIp)) {
            return cloudflareIp.strip();
        }
        List<String> chain = entries(forwardedFor);
        if (!chain.isEmpty()) {
            if (trustedHops <= 0) {
                return chain.get(0);
            }
            int at = chain.size() - trustedHops;
            return chain.get(Math.max(0, at));
        }
        return remoteAddr;
    }

    /** The valid addresses in an X-Forwarded-For value, in order. */
    static List<String> entries(String forwardedFor) {
        List<String> out = new ArrayList<>();
        if (forwardedFor == null) {
            return out;
        }
        for (String part : forwardedFor.split(",")) {
            String p = part.strip();
            if (valid(p)) {
                out.add(p.toLowerCase(Locale.ROOT));
            }
        }
        return out;
    }

    private static boolean valid(String ip) {
        return ip != null && IP.matcher(ip.strip()).matches() && (ip.contains(".") || ip.contains(":"));
    }

    private static String joined(Enumeration<String> values) {
        if (values == null || !values.hasMoreElements()) {
            return null;
        }
        return String.join(",", Collections.list(values));
    }

    /** The request with X-Forwarded-For replaced by the resolved address. */
    private static final class OneForwardedFor extends HttpServletRequestWrapper {
        private final String ip;

        OneForwardedFor(HttpServletRequest request, String ip) {
            super(request);
            this.ip = ip;
        }

        @Override
        public String getHeader(String name) {
            if (isForwarded(name)) {
                return null;
            }
            return isForwardedFor(name) ? ip : super.getHeader(name);
        }

        @Override
        public Enumeration<String> getHeaders(String name) {
            if (isForwarded(name)) {
                return Collections.emptyEnumeration();
            }
            return isForwardedFor(name) ? Collections.enumeration(ip == null ? List.<String>of() : List.of(ip)) : super.getHeaders(name);
        }

        @Override
        public Enumeration<String> getHeaderNames() {
            List<String> names = new ArrayList<>(Collections.list(super.getHeaderNames()));
            names.removeIf(OneForwardedFor::isForwarded);
            if (ip != null && names.stream().noneMatch(OneForwardedFor::isForwardedFor)) {
                names.add("X-Forwarded-For");
            }
            return Collections.enumeration(names);
        }

        @Override
        public String getRemoteAddr() {
            return ip == null ? super.getRemoteAddr() : ip;
        }

        private static boolean isForwardedFor(String name) {
            return "X-Forwarded-For".equalsIgnoreCase(name);
        }

        /** The RFC 7239 "Forwarded" header would win over X-Forwarded-For downstream: a client could fake it. */
        private static boolean isForwarded(String name) {
            return "Forwarded".equalsIgnoreCase(name);
        }
    }
}
