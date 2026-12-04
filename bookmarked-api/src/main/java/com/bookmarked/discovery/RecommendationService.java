package com.bookmarked.discovery;

import com.bookmarked.auth.security.AuthUser;
import com.bookmarked.catalog.CatalogService;
import com.bookmarked.series.SeriesService;
import com.bookmarked.catalog.dto.CatalogDtos.BookCard;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * "Picked for you" on Discover: store books that share an author or a shelf (category)
 * with what you bought, or with books on your shelves you rated 4★ or more. Books you
 * bought or already track are left out. A shared author counts more than a shared
 * shelf; ties go to the better-rated book. Each pick says why it was chosen. When there
 * is nothing to go on yet (a guest, or no purchases), readers' favourites are shown.
 */
@Service
public class RecommendationService {

    public record Suggestion(BookCard book, String reason) {
    }

    public record ForYou(boolean personal, List<Suggestion> picks) {
    }

    static final int LIMIT = 10;
    private static final int SERIES_WEIGHT = 6;
    private static final int AUTHOR_WEIGHT = 3;
    private static final int SHELF_WEIGHT = 1;
    private static final String FAVOURITE = "Loved by our readers";

    private final JdbcTemplate jdbc;
    private final CatalogService catalog;
    private final SeriesService series;

    public RecommendationService(JdbcTemplate jdbc, CatalogService catalog, SeriesService series) {
        this.jdbc = jdbc;
        this.catalog = catalog;
        this.series = series;
    }

    @Transactional(readOnly = true)
    public ForYou forYou(AuthUser caller) {
        if (caller == null || caller.isStaff()) {
            return new ForYou(false, favourites(Set.of(), LIMIT));
        }
        long userId = caller.id();

        // what the reader bought (newest first), then books they loved on their shelves
        Map<Long, String> seeds = new LinkedHashMap<>();
        Map<Long, String> seedVerb = new HashMap<>();
        jdbc.query("""
                select v.book_id, b.title from order_items oi
                join orders o on o.id = oi.order_id
                join book_variants v on v.id = oi.variant_id
                join books b on b.id = v.book_id
                where o.user_id = ? and o.status in ('CONFIRMED', 'COMPLETED')
                  and oi.fulfillment_status not in ('CANCELLED', 'RETURNED')
                order by o.created_at desc
                """, rs -> {
            seeds.putIfAbsent(rs.getLong(1), rs.getString(2));
            seedVerb.putIfAbsent(rs.getLong(1), "bought");
        }, userId);
        jdbc.query("""
                select w.book_id, b.title from library_items li
                join works w on w.id = li.work_id
                join books b on b.id = w.book_id
                where li.user_id = ? and li.rating >= 4
                order by li.updated_at desc
                """, rs -> {
            seeds.putIfAbsent(rs.getLong(1), rs.getString(2));
            seedVerb.putIfAbsent(rs.getLong(1), "loved");
        }, userId);

        // never suggest what they already have
        Set<Long> exclude = new HashSet<>(seeds.keySet());
        exclude.addAll(jdbc.queryForList("""
                select w.book_id from library_items li join works w on w.id = li.work_id
                where li.user_id = ? and w.book_id is not null
                """, Long.class, userId));

        // books they're reading or finished: their series' next books are suggested too
        List<Long> onTheGo = jdbc.queryForList("""
                select w.book_id from library_items li join works w on w.id = li.work_id
                where li.user_id = ? and w.book_id is not null and li.status in ('READING', 'COMPLETED')
                """, Long.class, userId);

        if (seeds.isEmpty() && onTheGo.isEmpty()) {
            return new ForYou(false, favourites(exclude, LIMIT));
        }

        List<Long> seedIds = new ArrayList<>(seeds.keySet());
        Map<Long, Integer> score = new HashMap<>();
        Map<Long, String> reason = new HashMap<>();

        // the next book in a series they bought, loved, are reading or finished comes first
        Set<Long> inSeries = new HashSet<>(seeds.keySet());
        inSeries.addAll(onTheGo);
        series.nextAfter(inSeries).forEach((book, name) -> {
            if (!exclude.contains(book)) {
                score.merge(book, SERIES_WEIGHT, Integer::sum);
                reason.putIfAbsent(book, "Next in " + name);
            }
        });

        // shared authors
        Map<Long, String> authorNames = new HashMap<>();
        if (!seedIds.isEmpty()) {
            jdbc.query("select distinct a.id, a.name from book_authors ba join authors a on a.id = ba.author_id where ba.book_id in ("
                    + marks(seedIds) + ")", rs -> {
                authorNames.put(rs.getLong(1), rs.getString(2));
            }, seedIds.toArray());
        }
        if (!authorNames.isEmpty()) {
            List<Long> authorIds = new ArrayList<>(authorNames.keySet());
            jdbc.query("select ba.book_id, ba.author_id from book_authors ba join books b on b.id = ba.book_id "
                    + "where b.active and ba.author_id in (" + marks(authorIds) + ")", rs -> {
                long book = rs.getLong(1);
                if (!exclude.contains(book)) {
                    score.merge(book, AUTHOR_WEIGHT, Integer::sum);
                    reason.putIfAbsent(book, "More by " + authorNames.get(rs.getLong(2)));
                }
            }, authorIds.toArray());
        }

        // shared shelves: remember the most recent seed on each shelf to explain the pick
        Map<Long, Long> shelfSeed = new LinkedHashMap<>();
        if (!seedIds.isEmpty()) {
            jdbc.query("select bc.book_id, bc.category_id from book_categories bc where bc.book_id in (" + marks(seedIds) + ")",
                    rs -> {
                        shelfSeed.merge(rs.getLong(2), rs.getLong(1),
                                (a, b) -> seedIds.indexOf(a) <= seedIds.indexOf(b) ? a : b);
                    }, seedIds.toArray());
        }
        if (!shelfSeed.isEmpty()) {
            List<Long> shelfIds = new ArrayList<>(shelfSeed.keySet());
            jdbc.query("select bc.book_id, bc.category_id from book_categories bc join books b on b.id = bc.book_id "
                    + "where b.active and bc.category_id in (" + marks(shelfIds) + ")", rs -> {
                long book = rs.getLong(1);
                if (!exclude.contains(book)) {
                    score.merge(book, SHELF_WEIGHT, Integer::sum);
                    long seed = shelfSeed.get(rs.getLong(2));
                    reason.putIfAbsent(book, "Because you " + seedVerb.get(seed) + " " + seeds.get(seed));
                }
            }, shelfIds.toArray());
        }

        // best score first, then the better-rated book (byIds keeps this order and drops inactive books)
        List<Suggestion> picks = new ArrayList<>();
        if (!score.isEmpty()) {
            List<Long> candidates = new ArrayList<>(score.keySet());
            Map<Long, BigDecimal> rating = new HashMap<>();
            jdbc.query("select id, avg_rating from books where id in (" + marks(candidates) + ")",
                    rs -> {
                        rating.put(rs.getLong(1), rs.getBigDecimal(2));
                    }, candidates.toArray());
            List<Long> ranked = candidates.stream()
                    .sorted(Comparator.<Long>comparingInt(id -> -score.get(id))
                            .thenComparing(id -> rating.getOrDefault(id, BigDecimal.ZERO), Comparator.reverseOrder())
                            .thenComparing(Comparator.naturalOrder()))
                    .limit(CatalogService.MAX_BY_IDS)
                    .toList();
            catalog.byIds(ranked).stream()
                    .limit(LIMIT)
                    .forEach(c -> picks.add(new Suggestion(c, reason.get(c.id()))));
        }

        if (picks.size() < LIMIT / 2) {
            Set<Long> taken = new HashSet<>(exclude);
            picks.forEach(p -> taken.add(p.book().id()));
            picks.addAll(favourites(taken, LIMIT - picks.size()));
        }
        return new ForYou(true, picks);
    }

    /** The best-rated books in the shop, skipping the ones given. */
    private List<Suggestion> favourites(Set<Long> exclude, int limit) {
        List<Long> ids = jdbc.queryForList(
                "select id from books where active order by avg_rating desc, rating_count desc, id limit 60", Long.class);
        return catalog.byIds(ids.stream().filter(id -> !exclude.contains(id)).toList()).stream()
                .limit(limit)
                .map(c -> new Suggestion(c, FAVOURITE))
                .toList();
    }

    private static String marks(Collection<?> values) {
        return String.join(", ", java.util.Collections.nCopies(values.size(), "?"));
    }
}
