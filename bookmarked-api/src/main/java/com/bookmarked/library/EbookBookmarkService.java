package com.bookmarked.library;

import com.bookmarked.auth.security.AuthUser;
import com.bookmarked.common.ApiException;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;

/** Page bookmarks inside an owned e-book. Adding the same page twice keeps one bookmark. */
@Service
public class EbookBookmarkService {

    public record Bookmark(Long id, int page, String label, java.time.Instant createdAt) {
    }

    public record BookmarkRequest(@NotNull @Min(1) @Max(100000) Integer page, @Size(max = 120) String label) {
    }

    static final int MAX_PER_BOOK = 200;

    private static final RowMapper<Bookmark> MAPPER = (rs, i) -> new Bookmark(rs.getLong(1), rs.getInt(2),
            rs.getString(3), rs.getTimestamp(4).toInstant());

    private final JdbcTemplate jdbc;
    private final LibraryService library;
    private final Clock clock;

    public EbookBookmarkService(JdbcTemplate jdbc, LibraryService library, Clock clock) {
        this.jdbc = jdbc;
        this.library = library;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<Bookmark> list(AuthUser caller, long variantId) {
        library.requireOwned(caller, variantId);
        return jdbc.query("select id, page, label, created_at from ebook_bookmarks where user_id = ? and variant_id = ? order by page",
                MAPPER, caller.id(), variantId);
    }

    @Transactional
    public Bookmark add(AuthUser caller, long variantId, BookmarkRequest req) {
        library.requireOwned(caller, variantId);
        Integer count = jdbc.queryForObject("select count(*) from ebook_bookmarks where user_id = ? and variant_id = ?",
                Integer.class, caller.id(), variantId);
        String label = req.label() == null || req.label().isBlank() ? null : req.label().strip();
        if (count != null && count >= MAX_PER_BOOK) {
            throw ApiException.conflict("TOO_MANY_BOOKMARKS",
                    "You can keep up to " + MAX_PER_BOOK + " bookmarks in one book. Remove one to add another.");
        }
        try {
            jdbc.update("insert into ebook_bookmarks (user_id, variant_id, page, label, created_at) values (?, ?, ?, ?, ?)",
                    caller.id(), variantId, req.page(), label, Timestamp.from(clock.instant()));
        } catch (DuplicateKeyException alreadyThere) {
            // the page is bookmarked already: keep the one there
        }
        return jdbc.queryForObject("select id, page, label, created_at from ebook_bookmarks where user_id = ? and variant_id = ? and page = ?",
                MAPPER, caller.id(), variantId, req.page());
    }

    @Transactional
    public void remove(AuthUser caller, long variantId, long bookmarkId) {
        library.requireOwned(caller, variantId);
        int removed = jdbc.update("delete from ebook_bookmarks where id = ? and user_id = ? and variant_id = ?",
                bookmarkId, caller.id(), variantId);
        if (removed == 0) {
            throw ApiException.notFound("BOOKMARK_NOT_FOUND", "That bookmark doesn't exist.");
        }
    }
}
