package com.bookmarked.discovery.finder;

import com.bookmarked.auth.security.AuthUser;
import com.bookmarked.common.ClientInfo;
import com.bookmarked.common.RateLimitService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Discover", description = "Find books in the shop and beyond")
public class BookFinderController {

    private final BookFinderService finder;
    private final RateLimitService rateLimit;

    public BookFinderController(BookFinderService finder, RateLimitService rateLimit) {
        this.finder = finder;
        this.rateLimit = rateLimit;
    }

    @Operation(summary = "Book Finder: where to get a book legally (our shop, free public-domain copies, library loans, official prices)")
    @GetMapping("/api/discover/finder")
    public BookFinderService.Finder find(@AuthenticationPrincipal AuthUser caller, @RequestParam String title,
                                         @RequestParam(required = false) String author, HttpServletRequest http) {
        rateLimit.check(RateLimitService.Rule.DISCOVERY,
                caller != null ? "user:" + caller.id() : "ip:" + ClientInfo.from(http).ipAddress());
        return finder.find(title, author);
    }
}
