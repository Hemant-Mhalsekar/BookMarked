package com.bookmarked.collection;

import com.bookmarked.auth.security.AuthUser;
import com.bookmarked.catalog.CatalogService;
import com.bookmarked.catalog.dto.CatalogDtos.BookCard;
import com.bookmarked.common.ApiException;
import com.bookmarked.common.CustomerOnly;
import com.bookmarked.discovery.DiscoveryService;
import com.bookmarked.discovery.ExternalBook;
import com.bookmarked.discovery.Isbns;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * My Library beyond purchased e-books: any book a reader has, wants or has read,
 * whether bought here, found through Discover or scanned off their shelf. One row per
 * user and work; every query is scoped to the caller. Purchased e-book entitlements
 * stay in user_library and are not touched here.
 */
@Service
public class CollectionService {

    public static final Set<String> STATUSES = Set.of("UNREAD", "WANT_TO_READ", "READING", "COMPLETED", "SKIPPED");
    public static final Set<String> OWNERSHIP = Set.of("NONE", "PHYSICAL", "DIGITAL", "BOTH");
    static final Set<String> VIA = Set.of("SCAN", "SEARCH", "STORE", "MANUAL", "UPLOAD");
    static final int MAX_ITEMS = 2000;

    /** Exactly one of isbn, source+ref or bookId says which book. */
    public record AddItemRequest(@Size(max = 20) String isbn, @Size(max = 20) String source, @Size(max = 80) String ref,
                                 Long bookId, String status, String ownership, String via) {
    }

    /** A book no catalogue knows, typed in by the reader. Status and ownership as when adding any book. */
    public record ManualBookRequest(@NotBlank(message = "Enter the title") @Size(max = 255) String title,
                                    @Size(max = 255) String subtitle,
                                    @Size(max = 10) List<@NotBlank @Size(max = 120) String> authors,
                                    @Min(value = 1000, message = "Enter a year such as 1998") @Max(2100) Integer year,
                                    @Size(max = 255) String publisher,
                                    @Min(1) @Max(20000) Integer pages,
                                    String status, String ownership) {
    }

    public record UpdateItemRequest(String status, String ownership, @Min(0) @Max(5) Integer rating,
                                    @Size(max = 2000) String notes, @Min(0) @Max(100) Integer progressPercent,
                                    @Min(0) @Max(100000) Integer currentPage) {
    }

    public record WorkView(Long id, String title, String subtitle, List<String> authors, String coverUrl,
                           Integer firstPublishedYear, String source, String sourceRef, String storeSlug) {
    }

    public record EditionView(Long id, String isbn13, String isbn10, String publisher, String publishedDate,
                              Integer pageCount, String format) {
    }

    public record Item(Long id, String status, String ownership, Integer rating, String notes, Integer progressPercent,
                       Integer currentPage, String addedVia, Instant startedAt, Instant finishedAt, Instant createdAt,
                       Instant updatedAt, WorkView work, EditionView edition, boolean newlyAdded) {
    }

    public record AddResult(Item item, boolean created) {
    }

    public record Stats(int total, int unread, int wantToRead, int reading, int completed, int skipped,
                        int physical, int digital, int both) {
    }

    private static final String SELECT = """
            select li.id, li.status, li.ownership, li.rating, li.notes, li.progress_percent, li.current_page, li.added_via,
                   li.started_at, li.finished_at, li.created_at, li.updated_at,
                   w.id, w.title, w.subtitle, w.authors, w.cover_url, w.first_published_year, w.source, w.source_ref, b.slug,
                   e.id, e.isbn13, e.isbn10, e.publisher, e.published_date, e.page_count, e.format, b.active, li.is_new
            from library_items li
            join works w on w.id = li.work_id
            left join books b on b.id = w.book_id
            left join editions e on e.id = li.edition_id
            """;

    private final JdbcTemplate jdbc;
    private final WorkStore works;
    private final DiscoveryService discovery;
    private final CatalogService catalog;
    private final Clock clock;

    public CollectionService(JdbcTemplate jdbc, WorkStore works, DiscoveryService discovery, CatalogService catalog,
                             Clock clock) {
        this.jdbc = jdbc;
        this.works = works;
        this.discovery = discovery;
        this.catalog = catalog;
        this.clock = clock;
    }

    @Transactional
    public AddResult add(AuthUser caller, AddItemRequest req) {
        CustomerOnly.require(caller);
        int given = (req.isbn() != null && !req.isbn().isBlank() ? 1 : 0)
                + (req.ref() != null && !req.ref().isBlank() ? 1 : 0)
                + (req.bookId() != null ? 1 : 0);
        if (given != 1) {
            throw ApiException.badRequest("INVALID_BOOK", "Say which book: an ISBN, a search result or a store book.");
        }
        String ownership = req.ownership() == null ? "NONE" : enumValue(req.ownership(), OWNERSHIP, "INVALID_OWNERSHIP");
        String status = req.status() == null
                ? (ownership.equals("NONE") ? "WANT_TO_READ" : "UNREAD")
                : enumValue(req.status(), STATUSES, "INVALID_STATUS");
        String via = req.via() == null ? "SEARCH" : enumValue(req.via(), VIA, "INVALID_VIA");

        WorkStore.Ids ids = resolve(req);
        Optional<Long> existing = jdbc.queryForList("select id from library_items where user_id = ? and work_id = ?",
                Long.class, caller.id(), ids.workId()).stream().findFirst();
        if (existing.isPresent()) {
            // adding again is harmless: it can upgrade "want to read" to "I own it"
            if (!ownership.equals("NONE")) {
                jdbc.update("update library_items set ownership = ?, updated_at = ? where id = ? and ownership = 'NONE'",
                        ownership, Timestamp.from(clock.instant()), existing.get());
            }
            return new AddResult(get(caller, existing.get()), false);
        }
        Timestamp now = Timestamp.from(clock.instant());
        jdbc.update("""
                insert into library_items (user_id, work_id, edition_id, status, ownership, added_via, started_at,
                                           finished_at, progress_percent, created_at, updated_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, caller.id(), ids.workId(), ids.editionId(), status, ownership, via,
                status.equals("READING") || status.equals("COMPLETED") ? now : null,
                status.equals("COMPLETED") ? now : null,
                status.equals("COMPLETED") ? 100 : null, now, now);
        Long id = jdbc.queryForObject("select id from library_items where user_id = ? and work_id = ?", Long.class,
                caller.id(), ids.workId());
        return new AddResult(get(caller, id), true);
    }

    @Transactional(readOnly = true)
    public List<Item> list(AuthUser caller, String status, String ownership, String q, String sort) {
        CustomerOnly.require(caller);
        StringBuilder where = new StringBuilder(" where li.user_id = ?");
        List<Object> args = new ArrayList<>(List.of(caller.id()));
        if (status != null && !status.isBlank()) {
            where.append(" and li.status = ?");
            args.add(enumValue(status, STATUSES, "INVALID_STATUS"));
        }
        if (ownership != null && !ownership.isBlank()) {
            String o = ownership.strip().toUpperCase(Locale.ROOT);
            switch (o) {
                case "OWNED" -> where.append(" and li.ownership <> 'NONE'");
                case "PHYSICAL" -> where.append(" and li.ownership in ('PHYSICAL', 'BOTH')");
                case "DIGITAL" -> where.append(" and li.ownership in ('DIGITAL', 'BOTH')");
                default -> throw ApiException.badRequest("INVALID_OWNERSHIP", "Filter by owned, physical or digital.");
            }
        }
        if (q != null && !q.isBlank()) {
            String term = "%" + q.strip().toLowerCase(Locale.ROOT).replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
            where.append(" and (lower(w.title) like ? escape '!' or lower(w.authors) like ? escape '!')");
            args.add(term);
            args.add(term);
        }
        String order = switch (sort == null ? "recent" : sort.toLowerCase(Locale.ROOT)) {
            case "title" -> " order by w.title, li.id";
            case "author" -> " order by w.authors, w.title, li.id";
            case "rating" -> " order by li.rating is null, li.rating desc, li.updated_at desc";
            case "recent" -> " order by li.updated_at desc, li.id desc";
            default -> throw ApiException.badRequest("INVALID_SORT", "Sort by recent, title, author or rating.");
        };
        args.add(MAX_ITEMS);
        return jdbc.query(SELECT + where + order + " limit ?", MAPPER, args.toArray());
    }

    @Transactional(readOnly = true)
    public Stats stats(AuthUser caller) {
        CustomerOnly.require(caller);
        Map<String, Integer> s = new LinkedHashMap<>();
        Map<String, Integer> o = new LinkedHashMap<>();
        jdbc.query("select status, ownership, count(*) from library_items where user_id = ? group by status, ownership",
                rs -> {
                    s.merge(rs.getString(1), rs.getInt(3), Integer::sum);
                    o.merge(rs.getString(2), rs.getInt(3), Integer::sum);
                }, caller.id());
        int total = s.values().stream().mapToInt(Integer::intValue).sum();
        return new Stats(total, s.getOrDefault("UNREAD", 0), s.getOrDefault("WANT_TO_READ", 0),
                s.getOrDefault("READING", 0), s.getOrDefault("COMPLETED", 0), s.getOrDefault("SKIPPED", 0),
                o.getOrDefault("PHYSICAL", 0), o.getOrDefault("DIGITAL", 0), o.getOrDefault("BOTH", 0));
    }

    @Transactional(readOnly = true)
    public Item get(AuthUser caller, long id) {
        CustomerOnly.require(caller);
        List<Item> rows = jdbc.query(SELECT + " where li.id = ? and li.user_id = ?", MAPPER, id, caller.id());
        if (rows.isEmpty()) {
            throw ApiException.notFound("ITEM_NOT_FOUND", "That book isn't in your library.");
        }
        return rows.get(0);
    }

    @Transactional
    public Item update(AuthUser caller, long id, UpdateItemRequest req) {
        Item item = get(caller, id);
        Instant now = clock.instant();
        String status = req.status() == null ? item.status() : enumValue(req.status(), STATUSES, "INVALID_STATUS");
        String ownership = req.ownership() == null ? item.ownership() : enumValue(req.ownership(), OWNERSHIP, "INVALID_OWNERSHIP");
        Integer rating = req.rating() == null ? item.rating() : (req.rating() == 0 ? null : req.rating());
        String notes = req.notes() == null ? item.notes() : WorkStore.cut(req.notes(), 2000);
        Integer progress = req.progressPercent() == null ? item.progressPercent() : req.progressPercent();
        Integer page = req.currentPage() == null ? item.currentPage() : (req.currentPage() == 0 ? null : req.currentPage());
        Instant started = item.startedAt();
        Instant finished = item.finishedAt();

        // progress implies reading; finishing implies 100%
        if (req.status() == null && progress != null && progress > 0 && progress < 100
                && (status.equals("WANT_TO_READ") || status.equals("UNREAD"))) {
            status = "READING";
        }
        if (req.status() == null && progress != null && progress == 100) {
            status = "COMPLETED";
        }
        if ((status.equals("READING") || status.equals("COMPLETED")) && started == null) {
            started = now;
        }
        // taking a finished book back to "reading" or "want to read" starts it again, not at 100%
        if (req.progressPercent() == null && !status.equals("COMPLETED") && progress != null && progress == 100) {
            progress = 0;
            page = null;
        }
        if (status.equals("COMPLETED")) {
            finished = finished == null || !item.status().equals("COMPLETED") ? now : finished;
            progress = 100;
        } else {
            finished = null;
        }
        jdbc.update("""
                update library_items set status = ?, ownership = ?, rating = ?, notes = ?, progress_percent = ?,
                       current_page = ?, started_at = ?, finished_at = ?, updated_at = ?, is_new = false
                where id = ? and user_id = ?
                """, status, ownership, rating, notes, progress, page, ts(started), ts(finished), ts(now), id, caller.id());
        return get(caller, id);
    }

    /** "Got it": the new-book notes on My Library are cleared. */
    @Transactional
    public void markSeen(AuthUser caller) {
        CustomerOnly.require(caller);
        jdbc.update("update library_items set is_new = false where user_id = ? and is_new", caller.id());
    }

    /**
     * Adds a book typed in by the reader. It's theirs alone (never shown or matched for anyone
     * else). Typing the same title and authors again returns the book already on the shelves.
     */
    @Transactional
    public AddResult addManual(AuthUser caller, ManualBookRequest req) {
        CustomerOnly.require(caller);
        WorkStore.Manual m = manual(req);
        String ownership = req.ownership() == null ? "NONE" : enumValue(req.ownership(), OWNERSHIP, "INVALID_OWNERSHIP");
        String status = req.status() == null
                ? (ownership.equals("NONE") ? "WANT_TO_READ" : "UNREAD")
                : enumValue(req.status(), STATUSES, "INVALID_STATUS");
        Optional<Long> same = jdbc.queryForList("""
                select li.id from library_items li join works w on w.id = li.work_id
                where li.user_id = ? and w.source = 'MANUAL' and w.owner_user_id = ?
                  and lower(w.title) = ? and coalesce(lower(w.authors), '') = ?
                """, Long.class, caller.id(), caller.id(), m.title().toLowerCase(Locale.ROOT),
                Optional.ofNullable(Authors.join(m.authors())).orElse("").toLowerCase(Locale.ROOT)).stream().findFirst();
        if (same.isPresent()) {
            return new AddResult(get(caller, same.get()), false);
        }
        WorkStore.Ids ids = works.manualWork(caller.id(), m);
        Timestamp now = Timestamp.from(clock.instant());
        jdbc.update("""
                insert into library_items (user_id, work_id, edition_id, status, ownership, added_via, started_at,
                                           finished_at, progress_percent, created_at, updated_at)
                values (?, ?, ?, ?, ?, 'MANUAL', ?, ?, ?, ?, ?)
                """, caller.id(), ids.workId(), ids.editionId(), status, ownership,
                status.equals("READING") || status.equals("COMPLETED") ? now : null,
                status.equals("COMPLETED") ? now : null,
                status.equals("COMPLETED") ? 100 : null, now, now);
        Long id = jdbc.queryForObject("select id from library_items where user_id = ? and work_id = ?", Long.class,
                caller.id(), ids.workId());
        return new AddResult(get(caller, id), true);
    }

    /** Fixes the details of a book the reader typed in (title, authors…). Other books' details come from their source. */
    @Transactional
    public Item updateManual(AuthUser caller, long id, ManualBookRequest req) {
        get(caller, id);
        List<Object[]> rows = jdbc.query("""
                select w.id, li.edition_id, w.source, w.owner_user_id from library_items li join works w on w.id = li.work_id
                where li.id = ? and li.user_id = ?
                """, (rs, i) -> new Object[]{rs.getLong(1), rs.getObject(2), rs.getString(3), rs.getObject(4)}, id, caller.id());
        Object[] row = rows.get(0);
        Object owner = row[3];
        if (!"MANUAL".equals(row[2]) || owner == null || ((Number) owner).longValue() != caller.id()) {
            throw ApiException.conflict("NOT_EDITABLE", "Only books you typed in yourself can be edited.");
        }
        Long editionId = row[1] == null ? null : ((Number) row[1]).longValue();
        Long edition = works.updateManualWork((Long) row[0], editionId, manual(req));
        jdbc.update("update library_items set edition_id = ?, updated_at = ? where id = ?", edition,
                Timestamp.from(clock.instant()), id);
        return get(caller, id);
    }

    private static WorkStore.Manual manual(ManualBookRequest req) {
        List<String> authors = req.authors() == null ? List.of()
                : req.authors().stream().map(String::strip).filter(a -> !a.isEmpty()).distinct().toList();
        return new WorkStore.Manual(req.title().strip().replaceAll("\\s+", " "), blank(req.subtitle()), authors,
                req.year(), blank(req.publisher()), req.pages());
    }

    private static String blank(String s) {
        return s == null || s.isBlank() ? null : s.strip();
    }

    @Transactional
    public void remove(AuthUser caller, long id) {
        get(caller, id);
        Long workId = jdbc.queryForObject("select work_id from library_items where id = ?", Long.class, id);
        jdbc.update("delete from library_items where id = ? and user_id = ?", id, caller.id());
        works.deleteManualWorkIfUnused(workId, caller.id());   // a typed-in book goes with it
    }

    // ------------------------------------------------------------------

    private WorkStore.Ids resolve(AddItemRequest req) {
        if (req.bookId() != null) {
            BookCard card = catalog.byIds(List.of(req.bookId())).stream().findFirst()
                    .orElseThrow(() -> ApiException.notFound("BOOK_NOT_FOUND", "Book not found."));
            return new WorkStore.Ids(works.storeWork(card), null);
        }
        if (req.isbn() != null && !req.isbn().isBlank()) {
            String isbn13 = Isbns.toIsbn13(req.isbn()).orElseThrow(() ->
                    ApiException.badRequest("INVALID_ISBN", "That isn't a valid ISBN-10 or ISBN-13."));
            Optional<WorkStore.Ids> known = works.editionByIsbn(isbn13);
            if (known.isPresent()) {
                return known.get();
            }
            Optional<Long> storeBook = discovery.storeBookIdByIsbn(isbn13);
            List<String> unavailable = new ArrayList<>();
            Optional<DiscoveryService.Lookup> external = discovery.externalByIsbn(isbn13, unavailable);
            if (storeBook.isPresent()) {
                BookCard card = catalog.byIds(List.of(storeBook.get())).stream().findFirst().orElseThrow();
                long workId = works.storeWork(card);
                if (external.isPresent()) {
                    ExternalBook b = external.get().book();
                    return works.storeEdition(workId, isbn13, Isbns.toIsbn10(isbn13).orElse(null), b.title(), "UNKNOWN");
                }
                return works.storeEdition(workId, isbn13, Isbns.toIsbn10(isbn13).orElse(null), card.title(), "UNKNOWN");
            }
            if (external.isPresent()) {
                return works.externalWork(withIsbn(external.get().book(), isbn13), null);
            }
            if (!unavailable.isEmpty()) {
                throw ApiException.conflict("SOURCE_UNAVAILABLE", "Book catalogues aren't answering right now. Try again shortly.");
            }
            throw ApiException.notFound("BOOK_NOT_FOUND", "We couldn't find a book with that ISBN.");
        }
        String source = req.source() == null ? "" : req.source().strip().toUpperCase(Locale.ROOT);
        ExternalBook b = discovery.externalByRef(source, req.ref().strip())
                .orElseThrow(() -> ApiException.notFound("BOOK_NOT_FOUND", "That book couldn't be found at its source."));
        Long storeBook = b.isbn13() == null ? null : discovery.storeBookIdByIsbn(b.isbn13()).orElse(null);
        return works.externalWork(b, storeBook);
    }

    /** The ISBN the reader scanned is the edition they hold, even if the source matched another. */
    private static ExternalBook withIsbn(ExternalBook b, String isbn13) {
        if (isbn13.equals(b.isbn13())) {
            return b;
        }
        return new ExternalBook(b.source(), b.ref(), b.title(), b.subtitle(), b.authors(), b.publisher(),
                b.publishedDate(), b.firstPublishYear(), b.pageCount(), b.language(), isbn13,
                Isbns.toIsbn10(isbn13).orElse(null), b.coverUrl(), b.description(), b.infoUrl());
    }

    private static String enumValue(String raw, Set<String> allowed, String code) {
        String v = raw.strip().toUpperCase(Locale.ROOT);
        if (!allowed.contains(v)) {
            throw ApiException.badRequest(code, "Use one of " + String.join(", ", allowed.stream().sorted().toList()) + ".");
        }
        return v;
    }

    private static Timestamp ts(Instant i) {
        return i == null ? null : Timestamp.from(i);
    }

    private static Instant instant(java.sql.ResultSet rs, int col) throws java.sql.SQLException {
        Timestamp t = rs.getTimestamp(col);
        return t == null ? null : t.toInstant();
    }

    private static Integer integer(java.sql.ResultSet rs, int col) throws java.sql.SQLException {
        int v = rs.getInt(col);
        return rs.wasNull() ? null : v;
    }

    private static final RowMapper<Item> MAPPER = (rs, i) -> {
        Long editionId = rs.getObject(22) == null ? null : rs.getLong(22);
        boolean storeActive = rs.getBoolean(29);
        return new Item(rs.getLong(1), rs.getString(2), rs.getString(3), integer(rs, 4), rs.getString(5), integer(rs, 6),
                integer(rs, 7), rs.getString(8), instant(rs, 9), instant(rs, 10), instant(rs, 11), instant(rs, 12),
                new WorkView(rs.getLong(13), rs.getString(14), rs.getString(15), Authors.split(rs.getString(16)),
                        rs.getString(17), integer(rs, 18), rs.getString(19), rs.getString(20),
                        storeActive ? rs.getString(21) : null),
                editionId == null ? null : new EditionView(editionId, rs.getString(23), rs.getString(24), rs.getString(25),
                        rs.getString(26), integer(rs, 27), rs.getString(28)),
                rs.getBoolean(30));
    };
}
