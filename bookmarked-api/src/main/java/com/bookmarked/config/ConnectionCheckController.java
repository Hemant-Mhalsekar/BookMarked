package com.bookmarked.config;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Staff can see how the server sees their own connection, to check the client-IP settings
 * (see {@link ClientIpConfig}) against what the browser knows its address is.
 */
@RestController
@Tag(name = "Admin: diagnostics")
@SecurityRequirement(name = "bearerAuth")
public class ConnectionCheckController {

    public record ConnectionCheck(String resolvedIp, String socketAddress, String forwardedFor, String cfConnectingIp,
                                  int trustedHops, boolean cloudflare) {
    }

    private final int trustedHops;
    private final boolean cloudflare;

    public ConnectionCheckController(@Value("${app.client-ip.trusted-hops:0}") int trustedHops,
                                     @Value("${app.client-ip.cloudflare:false}") boolean cloudflare) {
        this.trustedHops = trustedHops;
        this.cloudflare = cloudflare;
    }

    @Operation(summary = "Your own address as the server sees it, and the forwarding headers it came with")
    @GetMapping("/api/admin/diagnostics/connection")
    public ConnectionCheck connection(HttpServletRequest request) {
        return new ConnectionCheck(request.getRemoteAddr(),
                (String) request.getAttribute(ClientIpConfig.ORIGINAL_REMOTE_ADDR),
                (String) request.getAttribute(ClientIpConfig.ORIGINAL_FORWARDED_FOR),
                (String) request.getAttribute(ClientIpConfig.ORIGINAL_CF_IP),
                trustedHops, cloudflare);
    }
}
