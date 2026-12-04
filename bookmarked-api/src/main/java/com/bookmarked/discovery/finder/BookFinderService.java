package com.bookmarked.discovery.finder;

import com.bookmarked.catalog.BookSearchCriteria;
import com.bookmarked.catalog.CatalogService;
import com.bookmarked.catalog.dto.CatalogDtos.BookCard;
import com.bookmarked.common.ApiException;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Book Finder: where to get a book, legally. Our shop first, then free public-domain copies
 * (Project Gutenberg, Internet Archive, Google Play), free library loans (Open Library) and
 * prices from official APIs (Google Play Books). Results are kept for 12 hours and say when
 * they were checked, as prices change.
 */
@Service
public class BookFinderService {

    private static final Logger log = LoggerFactory.getLogger(BookFinderService.class);
    private static final Duration KEEP = Duration.ofHours(12);

    public record Finder(String title, String author, List<FinderOption> options, List<String> unavailable,
                         boolean pricesAvailable, Instant checkedAt) {
    }

    private final CatalogService catalog;
    private final List<FinderSource> sources;
    private final Clock clock;
    private final Cache<String, Finder> cache = Caffeine.newBuilder().expireAfterWrite(KEEP).maximumSize(2_000).build();

    public BookFinderService(CatalogService catalog, List<FinderSource> sources, Clock clock) {
        this.catalog = catalog;
        // the order sections are filled in: free copies before loans and shops
        this.sources = sources.stream()
                .sorted((a, b) -> Integer.compare(rank(a), rank(b)))
                .toList();
        this.clock = clock;
    }

    public Finder find(String rawTitle, String rawAuthor) {
        String title = clean(rawTitle);
        String author = clean(rawAuthor);
        if (title.length() < 2 || title.length() > 200 || author.length() > 120) {
            throw ApiException.badRequest("INVALID_QUERY", "Give the book's title (and its author, if you know it).");
        }
        String key = FinderMatch.title(title) + "|" + author.toLowerCase(Locale.ROOT);
        Finder cached = cache.getIfPresent(key);
        if (cached != null) {
            return cached;
        }
        List<FinderOption> options = new ArrayList<>(inShop(title, author));
        List<String> unavailable = new ArrayList<>();
        boolean prices = false;
        for (FinderSource s : sources) {
            if (!s.enabled()) {
                continue;
            }
            prices |= s instanceof GooglePlayOffers;
            try {
                options.addAll(s.find(title, author.isEmpty() ? null : author));
            } catch (FinderSource.Unavailable e) {
                log.warn("{} didn't answer the Book Finder: {}", s.label(), e.getMessage());
                unavailable.add(s.label());
            }
        }
        options.removeIf(o -> o.url() == null || o.url().isBlank());   // nothing to open: not an option
        Finder result = new Finder(title, author.isEmpty() ? null : author, List.copyOf(options), List.copyOf(unavailable),
                prices, clock.instant());
        if (unavailable.isEmpty()) {
            cache.put(key, result);   // don't keep a half answer
        }
        return result;
    }

    private List<FinderOption> inShop(String title, String author) {
        List<FinderOption> out = new ArrayList<>();
        BookSearchCriteria criteria = BookSearchCriteria.of(title, null, null, null, null, null, null, null, null, null, 0, 10);
        for (BookCard card : catalog.search(criteria).content()) {
            if (FinderMatch.sameTitle(title, card.title()) && FinderMatch.sameAuthor(author, card.authors())) {
                out.add(new FinderOption(FinderOption.SHOP, "BookMarked", card.title(), String.join(", ", card.authors()),
                        "/book/" + card.slug(), null, null, card.fromPrice(), "INR",
                        card.discountPercent() > 0 ? card.discountPercent() + "% off" : null));
            }
        }
        return out;
    }

    private static int rank(FinderSource s) {
        return s instanceof GutenbergSource ? 0 : s instanceof OpenLibraryLending ? 1 : 2;
    }

    private static String clean(String s) {
        return s == null ? "" : s.strip().replaceAll("\\s+", " ");
    }
}
