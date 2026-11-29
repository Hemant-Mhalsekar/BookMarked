package com.bookmarked.home;

import com.bookmarked.banner.BannerService;
import com.bookmarked.catalog.BookSearchCriteria;
import com.bookmarked.catalog.CatalogService;
import com.bookmarked.catalog.dto.CatalogDtos.BookCard;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.util.List;

/**
 * Everything the home page shows, in one response: one round trip instead of six,
 * which matters most when the API has just woken up. Cached for a minute; banner
 * changes clear it at once.
 */
@Service
public class HomeService {

    static final int ROW = 6;
    static final Duration BEST_SELLER_WINDOW = Duration.ofDays(90);

    public record Home(List<BannerService.PublicBanner> banners, List<BookCard> featured, List<BookCard> newArrivals,
                       List<BookCard> bestSellers, List<BookCard> topRated, List<BookCard> ebooks) {
    }

    private final CatalogService catalog;
    private final BannerService banners;
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final Cache<String, Home> cache = Caffeine.newBuilder().expireAfterWrite(Duration.ofMinutes(1)).build();

    public HomeService(CatalogService catalog, BannerService banners, JdbcTemplate jdbc, Clock clock) {
        this.catalog = catalog;
        this.banners = banners;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    public Home home() {
        return cache.get("home", k -> load());
    }

    @EventListener(BannerService.BannersChanged.class)
    public void bannersChanged() {
        cache.invalidateAll();
    }

    private Home load() {
        return new Home(banners.live(),
                row(null, null, null, true, "relevance"),
                row(null, null, null, false, "newest"),
                bestSellers(),
                row(null, null, java.math.BigDecimal.valueOf(4), false, "rating"),
                row(null, "EBOOK", null, false, "relevance"));
    }

    private List<BookCard> row(String category, String format, java.math.BigDecimal minRating, boolean featured,
                               String sort) {
        return catalog.search(BookSearchCriteria.of(null, category, null, format, null, null, minRating, null,
                featured, sort, 0, ROW)).content();
    }

    /** Most copies sold in paid or COD orders over the last 90 days; empty until there are sales. */
    private List<BookCard> bestSellers() {
        List<Long> ids = jdbc.queryForList("""
                select bv.book_id from order_items oi
                join orders o on o.id = oi.order_id
                join book_variants bv on bv.id = oi.variant_id
                where o.status in ('CONFIRMED', 'COMPLETED') and oi.fulfillment_status <> 'CANCELLED'
                  and o.created_at >= ?
                group by bv.book_id
                order by sum(oi.quantity) desc, bv.book_id
                limit ?
                """, Long.class, Timestamp.from(clock.instant().minus(BEST_SELLER_WINDOW)), ROW);
        return ids.isEmpty() ? List.of() : catalog.byIds(ids);
    }
}
