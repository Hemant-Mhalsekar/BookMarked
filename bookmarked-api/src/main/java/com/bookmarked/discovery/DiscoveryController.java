package com.bookmarked.discovery;

import com.bookmarked.auth.security.AuthUser;
import com.bookmarked.common.ClientInfo;
import com.bookmarked.common.RateLimitService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Public discovery: logged-in callers also see which results are already in their library. */
@RestController
@Tag(name = "Discover", description = "Find books in the store and in external book catalogues")
public class DiscoveryController {

    private final DiscoveryService discovery;
    private final RecommendationService recommendations;
    private final RateLimitService rateLimit;

    public DiscoveryController(DiscoveryService discovery, RecommendationService recommendations, RateLimitService rateLimit) {
        this.discovery = discovery;
        this.recommendations = recommendations;
        this.rateLimit = rateLimit;
    }

    @Operation(summary = "Search the store and external catalogues (field: any, title, author, isbn, publisher)")
    @GetMapping("/api/discover/search")
    public DiscoveryService.SearchResults search(@AuthenticationPrincipal AuthUser caller, @RequestParam String q,
                                                 @RequestParam(required = false) String field, HttpServletRequest http) {
        rateLimit.check(RateLimitService.Rule.DISCOVERY, key(caller, http));
        return discovery.search(caller, q, field);
    }

    @Operation(summary = "Identify a book by ISBN-10 or ISBN-13: the store's edition first, then external sources")
    @GetMapping("/api/discover/isbn/{isbn}")
    public DiscoveryService.IsbnLookup isbn(@AuthenticationPrincipal AuthUser caller, @PathVariable String isbn,
                                            HttpServletRequest http) {
        rateLimit.check(RateLimitService.Rule.DISCOVERY, key(caller, http));
        return discovery.lookupIsbn(caller, isbn);
    }

    @Operation(summary = "Books picked for you from what you bought and loved (readers' favourites for guests)")
    @GetMapping("/api/discover/for-you")
    public RecommendationService.ForYou forYou(@AuthenticationPrincipal AuthUser caller) {
        return recommendations.forYou(caller);
    }

    private static String key(AuthUser caller, HttpServletRequest http) {
        return caller != null ? "user:" + caller.id() : "ip:" + ClientInfo.from(http).ipAddress();
    }
}
