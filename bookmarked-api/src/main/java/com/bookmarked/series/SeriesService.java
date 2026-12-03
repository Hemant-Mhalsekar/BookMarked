package com.bookmarked.series;

import com.bookmarked.catalog.CatalogService;
import com.bookmarked.catalog.CatalogText;
import com.bookmarked.catalog.dto.CatalogDtos.BookCard;
import com.bookmarked.common.ApiException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Series and their reading order. Staff keep them (admin API); readers see a series page,
 * "Book 2 of 5" on each book, and the next book in the series in their suggestions.
 * Only books visible in the shop are shown, numbered in order.
 */
@Service
public class SeriesService {

    public record Entry(int number, String label, BookCard book) {
    }

    public record SeriesView(long id, String name, String slug, String description, List<Entry> books) {
    }

    /** A book's place in one series, with the whole reading order. */
    public record Placement(String name, String slug, int number, String label, int total, List<Entry> books) {
    }

    public record SeriesRow(long id, String name, String slug, int books) {
    }

    public record EntryRequest(@NotNull Long bookId, @Size(max = 20) String label) {
    }

    public record SeriesRequest(@NotBlank @Size(max = 160) String name, @Size(max = 2000) String description,
                                @NotNull @Size(max = 200) List<@Valid @NotNull EntryRequest> books) {
    }

    public record AdminEntry(long bookId, String title, String label, boolean active) {
    }

    public record AdminSeries(long id, String name, String slug, String description, List<AdminEntry> books) {
    }

    private final JdbcTemplate jdbc;
    private final CatalogService catalog;
    private final Clock clock;

    public SeriesService(JdbcTemplate jdbc, CatalogService catalog, Clock clock) {
        this.jdbc = jdbc;
        this.catalog = catalog;
        this.clock = clock;
    }

    // ---- readers ----

    @Transactional(readOnly = true)
    public SeriesView bySlug(String slug) {
        List<Object[]> rows = jdbc.query("select id, name, slug, description from series where slug = ?",
                (rs, i) -> new Object[]{rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4)}, slug);
        if (rows.isEmpty()) {
            throw ApiException.notFound("SERIES_NOT_FOUND", "We couldn't find that series.");
        }
        Object[] s = rows.get(0);
        return new SeriesView((Long) s[0], (String) s[1], (String) s[2], (String) s[3], order((Long) s[0]));
    }

    /** Every series a book is in (usually one), with its place in each. */
    @Transactional(readOnly = true)
    public List<Placement> forBook(String bookSlug) {
        List<Long> bookIds = jdbc.queryForList("select id from books where slug = ? and active", Long.class, bookSlug);
        if (bookIds.isEmpty()) {
            throw ApiException.notFound("BOOK_NOT_FOUND", "Book not found.");
        }
        long bookId = bookIds.get(0);
        List<Placement> out = new ArrayList<>();
        jdbc.query("""
                select s.id, s.name, s.slug from series_books sb join series s on s.id = sb.series_id
                where sb.book_id = ? order by s.name
                """, rs -> {
            long seriesId = rs.getLong(1);
            String name = rs.getString(2);
            String slug = rs.getString(3);
            List<Entry> books = order(seriesId);
            books.stream().filter(e -> e.book().id().equals(bookId)).findFirst().ifPresent(e ->
                    out.add(new Placement(name, slug, e.number(), e.label(), books.size(), books)));
        }, bookId);
        return out;
    }

    /**
     * For suggestions: the next book (visible in the shop) after each of these books, in every
     * series they're in, with the series' name. Keys are the following books' ids.
     */
    @Transactional(readOnly = true)
    public Map<Long, String> nextAfter(Set<Long> bookIds) {
        Map<Long, String> next = new LinkedHashMap<>();
        if (bookIds.isEmpty()) {
            return next;
        }
        String marks = String.join(",", bookIds.stream().map(x -> "?").toList());
        jdbc.query("""
                select s.name, (
                    select nb.book_id from series_books nb join books b on b.id = nb.book_id
                    where nb.series_id = sb.series_id and nb.position > sb.position and b.active
                    order by nb.position limit 1)
                from series_books sb join series s on s.id = sb.series_id
                where sb.book_id in (""" + marks + ")", rs -> {
            long following = rs.getLong(2);
            if (!rs.wasNull()) {
                next.putIfAbsent(following, rs.getString(1));
            }
        }, bookIds.toArray());
        return next;
    }

    private List<Entry> order(long seriesId) {
        List<Long> ids = new ArrayList<>();
        Map<Long, String> labels = new HashMap<>();
        jdbc.query("select book_id, label from series_books where series_id = ? order by position", rs -> {
            ids.add(rs.getLong(1));
            labels.put(rs.getLong(1), rs.getString(2));
        }, seriesId);
        List<Entry> out = new ArrayList<>();
        int n = 0;
        List<BookCard> cards = new ArrayList<>();
        for (int from = 0; from < ids.size(); from += CatalogService.MAX_BY_IDS) {
            // keeps the order and drops hidden books; it takes a limited number at a time
            cards.addAll(catalog.byIds(ids.subList(from, Math.min(ids.size(), from + CatalogService.MAX_BY_IDS))));
        }
        for (BookCard card : cards) {
            n++;
            out.add(new Entry(n, labels.get(card.id()), card));
        }
        return out;
    }

    // ---- staff ----

    @Transactional(readOnly = true)
    public List<SeriesRow> list() {
        return jdbc.query("""
                select s.id, s.name, s.slug, count(sb.book_id) from series s
                left join series_books sb on sb.series_id = s.id
                group by s.id, s.name, s.slug order by s.name
                """, (rs, i) -> new SeriesRow(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getInt(4)));
    }

    @Transactional(readOnly = true)
    public AdminSeries get(long id) {
        List<Object[]> rows = jdbc.query("select name, slug, description from series where id = ?",
                (rs, i) -> new Object[]{rs.getString(1), rs.getString(2), rs.getString(3)}, id);
        if (rows.isEmpty()) {
            throw ApiException.notFound("SERIES_NOT_FOUND", "Series not found.");
        }
        List<AdminEntry> books = jdbc.query("""
                select b.id, b.title, sb.label, b.active from series_books sb join books b on b.id = sb.book_id
                where sb.series_id = ? order by sb.position
                """, (rs, i) -> new AdminEntry(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getBoolean(4)), id);
        Object[] s = rows.get(0);
        return new AdminSeries(id, (String) s[0], (String) s[1], (String) s[2], books);
    }

    @Transactional
    public AdminSeries create(SeriesRequest req) {
        Timestamp now = Timestamp.from(clock.instant());
        String name = req.name().strip();
        String slug = freeSlug(name, null);
        GeneratedKeyHolder key = new GeneratedKeyHolder();
        jdbc.update(c -> {
            PreparedStatement ps = c.prepareStatement(
                    "insert into series (name, slug, description, created_at, updated_at) values (?, ?, ?, ?, ?)",
                    Statement.RETURN_GENERATED_KEYS);
            ps.setString(1, name);
            ps.setString(2, slug);
            ps.setString(3, blankToNull(req.description()));
            ps.setTimestamp(4, now);
            ps.setTimestamp(5, now);
            return ps;
        }, key);
        long id = key.getKey().longValue();
        replaceBooks(id, req.books());
        return get(id);
    }

    @Transactional
    public AdminSeries update(long id, SeriesRequest req) {
        get(id);
        String name = req.name().strip();
        jdbc.update("update series set name = ?, slug = ?, description = ?, updated_at = ? where id = ?",
                name, freeSlug(name, id), blankToNull(req.description()), Timestamp.from(clock.instant()), id);
        replaceBooks(id, req.books());
        return get(id);
    }

    @Transactional
    public void delete(long id) {
        get(id);
        jdbc.update("delete from series_books where series_id = ?", id);
        jdbc.update("delete from series where id = ?", id);
    }

    private void replaceBooks(long id, List<EntryRequest> books) {
        Set<Long> seen = new HashSet<>();
        for (EntryRequest e : books) {
            if (!seen.add(e.bookId())) {
                throw ApiException.badRequest("DUPLICATE_BOOK", "Each book can be in a series only once.");
            }
        }
        if (!seen.isEmpty()) {
            String marks = String.join(",", seen.stream().map(x -> "?").toList());
            Integer found = jdbc.queryForObject("select count(*) from books where id in (" + marks + ")",
                    Integer.class, seen.toArray());
            if (found == null || found != seen.size()) {
                throw ApiException.badRequest("BOOK_NOT_FOUND", "One of the books no longer exists.");
            }
        }
        jdbc.update("delete from series_books where series_id = ?", id);
        int position = 0;
        for (EntryRequest e : books) {
            position++;
            jdbc.update("insert into series_books (series_id, book_id, position, label) values (?, ?, ?, ?)",
                    id, e.bookId(), position, blankToNull(e.label()));
        }
    }

    /** The name as a web address; "-2", "-3"… when another series has it. */
    private String freeSlug(String name, Long self) {
        String base = CatalogText.slugify(name);
        if (base.isBlank()) {
            base = "series";
        }
        String slug = base;
        for (int n = 2; ; n++) {
            List<Long> owner = jdbc.queryForList("select id from series where slug = ?", Long.class, slug);
            if (owner.isEmpty() || owner.get(0).equals(self)) {
                return slug;
            }
            slug = base + "-" + n;
        }
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.strip();
    }
}
