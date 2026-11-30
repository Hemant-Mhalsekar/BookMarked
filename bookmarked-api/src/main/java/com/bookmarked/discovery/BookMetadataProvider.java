package com.bookmarked.discovery;

import java.util.List;
import java.util.Optional;

/**
 * A source of book metadata outside the store's catalogue. Implementations call an
 * external API, so they may be slow or unavailable: they throw
 * {@link ProviderUnavailableException} rather than returning partial nonsense, and
 * {@link DiscoveryService} decides what to do next.
 */
public interface BookMetadataProvider {

    enum Field { ANY, TITLE, AUTHOR, ISBN, PUBLISHER }

    /** Stable id stored with works and editions, e.g. OPEN_LIBRARY. */
    String id();

    /** Shown to users next to results from this source. */
    String label();

    boolean enabled();

    List<ExternalBook> search(String query, Field field, int limit);

    Optional<ExternalBook> byIsbn(String isbn13);

    /** One book by this source's own id (for adding a search result to a library). */
    Optional<ExternalBook> byRef(String ref);

    class ProviderUnavailableException extends RuntimeException {
        public ProviderUnavailableException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
