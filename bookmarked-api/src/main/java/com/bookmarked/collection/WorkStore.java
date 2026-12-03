package com.bookmarked.collection;

import com.bookmarked.catalog.dto.CatalogDtos.BookCard;
import com.bookmarked.discovery.ExternalBook;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Component;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.Optional;

/**
 * Works and editions shared between users. A work is found by its source id
 * (Open Library work, Google volume, or store book); an edition by its ISBN-13,
 * which is unique, so one ISBN always leads to one work. Writes tolerate a
 * concurrent insert of the same row (unique key, then read it back).
 */
@Component
class WorkStore {

    record Ids(long workId, Long editionId) {
    }

    private final JdbcTemplate jdbc;
    private final Clock clock;

    WorkStore(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** The work for a store book (source STORE), created from its catalogue card. */
    long storeWork(BookCard book) {
        Optional<Long> existing = find("STORE", String.valueOf(book.id()));
        if (existing.isPresent()) {
            return existing.get();
        }
        return insertWork(book.title(), null, book.authors(), null, book.coverImageUrl(), null, "STORE",
                String.valueOf(book.id()), book.id());
    }

    /**
     * The work and edition for an external book. If the ISBN is already known, its
     * existing work is reused (no duplicates across sources); a store book selling the
     * same ISBN is linked.
     */
    Ids externalWork(ExternalBook b, Long storeBookId) {
        if (b.isbn13() != null) {
            Optional<Ids> byIsbn = editionByIsbn(b.isbn13());
            if (byIsbn.isPresent()) {
                return byIsbn.get();
            }
        }
        long workId = find(b.source(), b.ref()).orElseGet(() -> insertWork(b.title(), b.subtitle(), b.authors(),
                b.description(), b.coverUrl(), b.firstPublishYear(), b.source(), b.ref(), storeBookId));
        if (storeBookId != null) {
            jdbc.update("update works set book_id = ? where id = ? and book_id is null", storeBookId, workId);
        }
        Long editionId = b.isbn13() == null ? null : insertEdition(workId, b);
        return new Ids(workId, editionId);
    }

    /** An edition for a store work when the store sells this ISBN but no external source knows it. */
    Ids storeEdition(long workId, String isbn13, String isbn10, String title, String format) {
        Optional<Ids> byIsbn = editionByIsbn(isbn13);
        if (byIsbn.isPresent()) {
            return byIsbn.get();
        }
        ExternalBook bare = new ExternalBook("STORE", null, title, null, List.of(), null, null, null, null, null,
                isbn13, isbn10, null, null, null);
        return new Ids(workId, insertEdition(workId, bare, format));
    }

    /** What a reader types for a book no catalogue knows. */
    record Manual(String title, String subtitle, List<String> authors, Integer year, String publisher, Integer pages) {
    }

    /**
     * A book typed in by a reader: a work only they can see (owner_user_id), never matched for
     * anyone else, so it gets no ISBN. Publisher and pages go on an edition of its own.
     */
    Ids manualWork(long userId, Manual m) {
        long workId = insertWork(m.title(), m.subtitle(), m.authors(), null, null, m.year(), "MANUAL",
                java.util.UUID.randomUUID().toString(), null, userId);
        return new Ids(workId, manualEdition(workId, m));
    }

    /** Changes a reader's own typed-in book; returns the edition id it now uses. */
    Long updateManualWork(long workId, Long editionId, Manual m) {
        jdbc.update("""
                update works set title = ?, subtitle = ?, authors = ?, first_published_year = ?, updated_at = ?
                where id = ? and source = 'MANUAL'
                """, cut(m.title(), 255), cut(m.subtitle(), 255), cut(Authors.join(m.authors()), 500), m.year(),
                Timestamp.from(clock.instant()), workId);
        if (editionId != null) {
            jdbc.update("update editions set title = ?, publisher = ?, page_count = ? where id = ? and work_id = ?",
                    cut(m.title(), 255), cut(m.publisher(), 255), m.pages(), editionId, workId);
            return editionId;
        }
        return manualEdition(workId, m);
    }

    /** Deletes a reader's typed-in book once nothing on their shelves uses it. */
    void deleteManualWorkIfUnused(long workId, long userId) {
        Integer used = jdbc.queryForObject("select count(*) from library_items where work_id = ?", Integer.class, workId);
        if (used != null && used == 0) {
            jdbc.update("delete from editions where work_id = ? and source = 'MANUAL'", workId);
            jdbc.update("delete from works where id = ? and source = 'MANUAL' and owner_user_id = ?", workId, userId);
        }
    }

    private Long manualEdition(long workId, Manual m) {
        if (m.publisher() == null && m.pages() == null) {
            return null;
        }
        ExternalBook bare = new ExternalBook("MANUAL", null, m.title(), null, List.of(), m.publisher(), null, null,
                m.pages(), null, null, null, null, null, null);
        return insertEdition(workId, bare);
    }

    Optional<Ids> editionByIsbn(String isbn13) {
        return jdbc.query("select work_id, id from editions where isbn13 = ?",
                (rs, i) -> new Ids(rs.getLong(1), rs.getLong(2)), isbn13).stream().findFirst();
    }

    // ------------------------------------------------------------------

    private Optional<Long> find(String source, String ref) {
        return jdbc.queryForList("select id from works where source = ? and source_ref = ?", Long.class, source, ref)
                .stream().findFirst();
    }

    private long insertWork(String title, String subtitle, List<String> authors, String description, String cover,
                            Integer year, String source, String ref, Long bookId) {
        return insertWork(title, subtitle, authors, description, cover, year, source, ref, bookId, null);
    }

    private long insertWork(String title, String subtitle, List<String> authors, String description, String cover,
                            Integer year, String source, String ref, Long bookId, Long ownerUserId) {
        Timestamp now = Timestamp.from(clock.instant());
        GeneratedKeyHolder key = new GeneratedKeyHolder();
        try {
            jdbc.update(con -> {
                PreparedStatement ps = con.prepareStatement("""
                        insert into works (title, subtitle, authors, description, cover_url, first_published_year,
                                           source, source_ref, book_id, owner_user_id, created_at, updated_at)
                        values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """, Statement.RETURN_GENERATED_KEYS);
                ps.setString(1, cut(title, 255));
                ps.setString(2, cut(subtitle, 255));
                ps.setString(3, cut(Authors.join(authors), 500));
                ps.setString(4, cut(description, 20_000));
                ps.setString(5, cut(cover, 500));
                ps.setObject(6, year);
                ps.setString(7, source);
                ps.setString(8, ref);
                ps.setObject(9, bookId);
                ps.setObject(10, ownerUserId);
                ps.setTimestamp(11, now);
                ps.setTimestamp(12, now);
                return ps;
            }, key);
            return key.getKey().longValue();
        } catch (DuplicateKeyException e) {
            return find(source, ref).orElseThrow(() -> e);
        }
    }

    private Long insertEdition(long workId, ExternalBook b) {
        return insertEdition(workId, b, "UNKNOWN");
    }

    private Long insertEdition(long workId, ExternalBook b, String format) {
        Timestamp now = Timestamp.from(clock.instant());
        try {
            GeneratedKeyHolder key = new GeneratedKeyHolder();
            jdbc.update(con -> {
                PreparedStatement ps = con.prepareStatement("""
                        insert into editions (work_id, isbn13, isbn10, title, publisher, published_date, page_count,
                                              language, format, cover_url, source, source_ref, info_url, fetched_at)
                        values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """, Statement.RETURN_GENERATED_KEYS);
                ps.setLong(1, workId);
                ps.setString(2, b.isbn13());
                ps.setString(3, b.isbn10());
                ps.setString(4, cut(b.title(), 255));
                ps.setString(5, cut(b.publisher(), 255));
                ps.setString(6, cut(b.publishedDate(), 20));
                ps.setObject(7, b.pageCount());
                ps.setString(8, cut(b.language(), 16));
                ps.setString(9, format);
                ps.setString(10, cut(b.coverUrl(), 500));
                ps.setString(11, b.source());
                ps.setString(12, cut(b.ref(), 80));
                ps.setString(13, cut(b.infoUrl(), 500));
                ps.setTimestamp(14, now);
                return ps;
            }, key);
            return key.getKey().longValue();
        } catch (DuplicateKeyException e) {
            return editionByIsbn(b.isbn13()).map(Ids::editionId).orElseThrow(() -> e);
        }
    }

    static String cut(String s, int max) {
        if (s == null || s.isBlank()) {
            return null;
        }
        String t = s.strip();
        return t.length() <= max ? t : t.substring(0, max);
    }
}
