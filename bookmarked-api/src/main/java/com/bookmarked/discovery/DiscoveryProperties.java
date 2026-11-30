package com.bookmarked.discovery;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;

/**
 * {@code app.discovery.*}. Open Library needs no key but asks callers to identify
 * themselves in the User-Agent (with a contact) and to cache. Google Books is used
 * only when an API key is configured.
 */
@ConfigurationProperties(prefix = "app.discovery")
public record DiscoveryProperties(String userAgent, Duration searchCacheTtl, Duration isbnCacheTtl,
                                  OpenLibrary openLibrary, GoogleBooks googleBooks) {

    public record OpenLibrary(boolean enabled, String baseUrl) {
    }

    public record GoogleBooks(String apiKey, String baseUrl) {
    }

    public DiscoveryProperties {
        if (userAgent == null || userAgent.isBlank()) {
            userAgent = "BookMarked/1.0";
        }
        if (searchCacheTtl == null) {
            searchCacheTtl = Duration.ofHours(6);
        }
        if (isbnCacheTtl == null) {
            isbnCacheTtl = Duration.ofHours(24);
        }
        if (openLibrary == null) {
            openLibrary = new OpenLibrary(true, null);
        }
        if (googleBooks == null) {
            googleBooks = new GoogleBooks(null, null);
        }
    }
}
