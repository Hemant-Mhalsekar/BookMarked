package com.bookmarked.discovery;

import com.bookmarked.auth.security.AuthUser;
import com.bookmarked.catalog.BookSearchCriteria;
import com.bookmarked.catalog.CatalogService;
import com.bookmarked.catalog.dto.CatalogDtos.BookCard;
import com.bookmarked.common.ApiException;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Finds books in the store's catalogue first, then in external metadata sources.
 * <p>
 * Sources are tried in order (Open Library, then Google Books when configured) and
 * the first that answers with results wins: results are shown as the source returned
 * them, never mixed or re-ranked. Answers are cached (searches for hours, ISBN
 * lookups for a day, "not found" for an hour) so popular lookups don't hit the
 * external APIs again. Each external result is marked when the store sells the same
 * ISBN and when it's already in the caller's library.
 */
@Service
public class DiscoveryService {

    private static final Logger log = LoggerFactory.getLogger(DiscoveryService.class);
    static final int STORE_LIMIT = 6;
    static final int EXTERNAL_LIMIT = 12;

    public record ExternalResult(ExternalBook book, String sourceLabel, String storeSlug, Long libraryItemId) {
    }

    public record StoreResult(BookCard book, Long libraryItemId) {
    }

    public record SearchResults(String query, String field, List<StoreResult> store, List<ExternalResult> external,
                                String externalSource, List<String> unavailable) {
    }

    public record IsbnLookup(String isbn13, String isbn10, StoreResult storeBook, ExternalResult external,
                             List<String> unavailable) {
    }

    private final List<BookMetadataProvider> providers;
    private final CatalogService catalog;
    private final JdbcTemplate jdbc;
    private final Cache<String, List<ExternalBook>> searchCache;
    private final Cache<String, Optional<ExternalBook>> isbnCache;
    private final Cache<String, Boolean> missCache;

    public DiscoveryService(List<BookMetadataProvider> providers, CatalogService catalog, JdbcTemplate jdbc,
                            DiscoveryProperties props) {
        // Open Library first: it needs no key and is the default
        this.providers = providers.stream()
                .sorted((a, b) -> Boolean.compare(!"OPEN_LIBRARY".equals(a.id()), !"OPEN_LIBRARY".equals(b.id())))
                .toList();
        this.catalog = catalog;
        this.jdbc = jdbc;
        this.searchCache = Caffeine.newBuilder().expireAfterWrite(props.searchCacheTtl()).maximumSize(5_000).build();
        this.isbnCache = Caffeine.newBuilder().expireAfterWrite(props.isbnCacheTtl()).maximumSize(20_000).build();
        this.missCache = Caffeine.newBuilder().expireAfterWrite(java.time.Duration.ofHours(1)).maximumSize(20_000).build();
    }

    /** A cover staff can pick for a store book: the image to save, a smaller preview and where it came from. */
    public record CoverCandidate(String coverUrl, String previewUrl, String title, List<String> authors,
                                 Integer year, String sourceLabel, boolean sameTitle) {
    }

    public record CoverSearch(List<CoverCandidate> candidates, List<String> unavailable) {
    }

    /**
     * Covers for a book in the shop, found by title and author (one search per request, cached).
     * Books with the same title come first. Open Library covers are linked by cover id, at the
     * large size; they're never copied.
     */
    public CoverSearch coverCandidates(String rawTitle, String rawAuthor) {
        String title = rawTitle == null ? "" : rawTitle.strip().replaceAll("\\s+", " ");
        String author = rawAuthor == null ? "" : rawAuthor.strip().replaceAll("\\s+", " ");
        if (title.length() < 2 || title.length() > 200 || author.length() > 120) {
            throw ApiException.badRequest("INVALID_QUERY", "Give the book's title (and its author, if you know it).");
        }
        String query = author.isEmpty() ? title : title + " " + author;
        List<String> unavailable = new ArrayList<>();
        Map<String, CoverCandidate> found = new java.util.LinkedHashMap<>();
        String wanted = normalTitle(title);
        for (BookMetadataProvider p : providers) {
            if (!p.enabled()) {
                continue;
            }
            String key = p.id() + "|COVER|" + query.toLowerCase(Locale.ROOT);
            List<ExternalBook> results = searchCache.getIfPresent(key);
            if (results == null) {
                try {
                    results = p.search(query, BookMetadataProvider.Field.ANY, EXTERNAL_LIMIT);
                    searchCache.put(key, results);
                } catch (BookMetadataProvider.ProviderUnavailableException e) {
                    log.warn("{} cover search failed: {}", p.id(), e.getMessage());
                    unavailable.add(p.label());
                    continue;
                }
            }
            for (ExternalBook b : results) {
                if (b.coverUrl() == null || !b.coverUrl().startsWith("https://")) {
                    continue;
                }
                String large = b.coverUrl().replaceFirst("-[SM]\\.jpg$", "-L.jpg");
                boolean same = normalTitle(b.title()).equals(wanted);
                found.putIfAbsent(large, new CoverCandidate(large, b.coverUrl(), b.title(), b.authors(),
                        b.firstPublishYear(), p.label(), same));
            }
        }
        List<CoverCandidate> ranked = found.values().stream()
                .sorted((a, b) -> Boolean.compare(b.sameTitle(), a.sameTitle()))
                .limit(12)
                .toList();
        return new CoverSearch(ranked, unavailable);
    }

    static String normalTitle(String title) {
        if (title == null) {
            return "";
        }
        // "Sapiens: A Brief History of Humankind" and "Sapiens" are the same book
        int colon = title.indexOf(':');
        String main = colon > 0 ? title.substring(0, colon) : title;
        String t = main.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+", " ").strip();
        return t.replaceFirst("^(the|a|an) ", "");
    }

    public SearchResults search(AuthUser caller, String rawQuery, String rawField) {
        String query = rawQuery == null ? "" : rawQuery.strip().replaceAll("\\s+", " ");
        if (query.length() < 2 || query.length() > 120) {
            throw ApiException.badRequest("INVALID_QUERY", "Search for 2 to 120 characters.");
        }
        BookMetadataProvider.Field field = parseField(rawField);
        if (field == BookMetadataProvider.Field.ISBN) {
            query = Isbns.toIsbn13(query).orElseThrow(() ->
                    ApiException.badRequest("INVALID_ISBN", "That isn't a valid ISBN-10 or ISBN-13."));
        }
        Membership mine = membership(caller);

        List<StoreResult> store = new ArrayList<>();
        if (field != BookMetadataProvider.Field.PUBLISHER) {
            BookSearchCriteria criteria = field == BookMetadataProvider.Field.AUTHOR
                    ? BookSearchCriteria.of(null, null, query, null, null, null, null, null, null, null, 0, STORE_LIMIT)
                    : BookSearchCriteria.of(query, null, null, null, null, null, null, null, null, null, 0, STORE_LIMIT);
            for (BookCard card : catalog.search(criteria).content()) {
                store.add(new StoreResult(card, mine.byStoreBook.get(card.id())));
            }
        }

        List<String> unavailable = new ArrayList<>();
        List<ExternalBook> found = List.of();
        String used = null;
        for (BookMetadataProvider p : providers) {
            if (!p.enabled()) {
                continue;
            }
            String key = p.id() + "|" + field + "|" + query.toLowerCase(Locale.ROOT);
            List<ExternalBook> results = searchCache.getIfPresent(key);
            if (results == null) {
                try {
                    results = p.search(query, field, EXTERNAL_LIMIT);
                    searchCache.put(key, results);
                } catch (BookMetadataProvider.ProviderUnavailableException e) {
                    log.warn("{} search failed: {}", p.id(), e.getMessage());
                    unavailable.add(p.label());
                    continue;
                }
            }
            if (!results.isEmpty()) {
                found = results;
                used = p.label();
                break;
            }
        }
        return new SearchResults(query, field.name(), store, decorate(found, used, mine), used, unavailable);
    }

    public IsbnLookup lookupIsbn(AuthUser caller, String raw) {
        String isbn13 = Isbns.toIsbn13(raw).orElseThrow(() ->
                ApiException.badRequest("INVALID_ISBN", "That isn't a valid ISBN-10 or ISBN-13."));
        String isbn10 = Isbns.toIsbn10(isbn13).orElse(null);
        Membership mine = membership(caller);

        StoreResult store = storeBookIdByIsbn(isbn13).flatMap(id -> catalog.byIds(List.of(id)).stream().findFirst())
                .map(card -> new StoreResult(card, mine.byStoreBook.get(card.id())))
                .orElse(null);
        List<String> unavailable = new ArrayList<>();
        ExternalResult external = null;
        Optional<Lookup> hit = externalByIsbn(isbn13, unavailable);
        if (hit.isPresent()) {
            external = decorate(List.of(hit.get().book()), hit.get().label(), mine).get(0);
        }
        if (store == null && external == null && unavailable.isEmpty()) {
            throw ApiException.notFound("BOOK_NOT_FOUND",
                    "We couldn't find a book with that ISBN. You can add it to your library by hand.");
        }
        return new IsbnLookup(isbn13, isbn10, store, external, unavailable);
    }

    /** One book from an external source, for adding to a library (cached ISBN lookups first). */
    public record Lookup(ExternalBook book, String label) {
    }

    public Optional<Lookup> externalByIsbn(String isbn13, List<String> unavailable) {
        for (BookMetadataProvider p : providers) {
            if (!p.enabled()) {
                continue;
            }
            String key = p.id() + "|" + isbn13;
            if (missCache.getIfPresent(key) != null) {
                continue;
            }
            Optional<ExternalBook> cached = isbnCache.getIfPresent(key);
            if (cached == null) {
                try {
                    cached = p.byIsbn(isbn13);
                } catch (BookMetadataProvider.ProviderUnavailableException e) {
                    log.warn("{} ISBN lookup failed: {}", p.id(), e.getMessage());
                    unavailable.add(p.label());
                    continue;
                }
                if (cached.isPresent()) {
                    isbnCache.put(key, cached);
                } else {
                    missCache.put(key, Boolean.TRUE);
                }
            }
            if (cached.isPresent()) {
                return Optional.of(new Lookup(cached.get(), p.label()));
            }
        }
        return Optional.empty();
    }

    public Optional<ExternalBook> externalByRef(String source, String ref) {
        for (BookMetadataProvider p : providers) {
            if (p.id().equals(source) && p.enabled()) {
                try {
                    return p.byRef(ref);
                } catch (BookMetadataProvider.ProviderUnavailableException e) {
                    throw ApiException.conflict("SOURCE_UNAVAILABLE", p.label() + " isn't answering right now. Try again shortly.");
                }
            }
        }
        throw ApiException.badRequest("INVALID_SOURCE", "Unknown book source.");
    }

    /** The active store book selling this ISBN (as ISBN-13 or its ISBN-10), if any. */
    public Optional<Long> storeBookIdByIsbn(String isbn13) {
        List<String> forms = new ArrayList<>(List.of(isbn13));
        Isbns.toIsbn10(isbn13).ifPresent(forms::add);
        Map<String, Long> found = storeBooksByIsbn(forms);
        return found.values().stream().findFirst();
    }

    // ------------------------------------------------------------------

    private record Membership(Map<Long, Long> byStoreBook, Map<String, Long> byRef, Map<String, Long> byIsbn) {
    }

    private Membership membership(AuthUser caller) {
        Map<Long, Long> byStore = new HashMap<>();
        Map<String, Long> byRef = new HashMap<>();
        Map<String, Long> byIsbn = new HashMap<>();
        if (caller != null) {
            jdbc.query("""
                    select li.id, w.book_id, w.source, w.source_ref, e.isbn13 from library_items li
                    join works w on w.id = li.work_id left join editions e on e.id = li.edition_id
                    where li.user_id = ?
                    """, rs -> {
                long id = rs.getLong(1);
                long bookId = rs.getLong(2);
                if (!rs.wasNull()) {
                    byStore.put(bookId, id);
                }
                if (rs.getString(4) != null) {
                    byRef.put(rs.getString(3) + "|" + rs.getString(4), id);
                }
                if (rs.getString(5) != null) {
                    byIsbn.put(rs.getString(5), id);
                }
            }, caller.id());
        }
        return new Membership(byStore, byRef, byIsbn);
    }

    private List<ExternalResult> decorate(List<ExternalBook> books, String label, Membership mine) {
        Set<String> isbns = new LinkedHashSet<>();
        for (ExternalBook b : books) {
            if (b.isbn13() != null) {
                isbns.add(b.isbn13());
            }
            if (b.isbn10() != null) {
                isbns.add(b.isbn10());
            }
        }
        Map<String, String> slugs = storeSlugsByIsbn(isbns);
        List<ExternalResult> out = new ArrayList<>();
        for (ExternalBook b : books) {
            String slug = b.isbn13() != null ? slugs.get(b.isbn13()) : null;
            if (slug == null && b.isbn10() != null) {
                slug = slugs.get(b.isbn10());
            }
            Long item = mine.byRef.get(b.source() + "|" + b.ref());
            if (item == null && b.isbn13() != null) {
                item = mine.byIsbn.get(b.isbn13());
            }
            out.add(new ExternalResult(b, label, slug, item));
        }
        return out;
    }

    private Map<String, Long> storeBooksByIsbn(Collection<String> isbns) {
        Map<String, Long> found = new HashMap<>();
        if (isbns.isEmpty()) {
            return found;
        }
        String in = String.join(",", isbns.stream().map(i -> "?").toList());
        jdbc.query("select replace(v.isbn, '-', ''), b.id from book_variants v join books b on b.id = v.book_id "
                        + "where v.active = true and b.active = true and replace(v.isbn, '-', '') in (" + in + ")",
                rs -> {
                    found.putIfAbsent(rs.getString(1), rs.getLong(2));
                }, isbns.toArray());
        return found;
    }

    private Map<String, String> storeSlugsByIsbn(Collection<String> isbns) {
        Map<String, String> found = new HashMap<>();
        if (isbns.isEmpty()) {
            return found;
        }
        String in = String.join(",", isbns.stream().map(i -> "?").toList());
        jdbc.query("select replace(v.isbn, '-', ''), b.slug from book_variants v join books b on b.id = v.book_id "
                        + "where v.active = true and b.active = true and replace(v.isbn, '-', '') in (" + in + ")",
                rs -> {
                    found.putIfAbsent(rs.getString(1), rs.getString(2));
                }, isbns.toArray());
        return found;
    }

    static BookMetadataProvider.Field parseField(String raw) {
        if (raw == null || raw.isBlank()) {
            return BookMetadataProvider.Field.ANY;
        }
        try {
            return BookMetadataProvider.Field.valueOf(raw.strip().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw ApiException.badRequest("INVALID_FIELD", "Search by any, title, author, isbn or publisher.");
        }
    }
}
