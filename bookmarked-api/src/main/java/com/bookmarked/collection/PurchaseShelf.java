package com.bookmarked.collection;

import com.bookmarked.catalog.Book;
import com.bookmarked.catalog.BookFormat;
import com.bookmarked.catalog.BookRepository;
import com.bookmarked.catalog.dto.CatalogDtos.BookCard;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Puts the books you buy on your shelves: a paperback or hardcover makes you the owner
 * of a paper copy, an e-book of a digital copy, both of "paper & digital". New arrivals
 * are flagged (is_new) so My Library can say "new book added".
 */
@Component
public class PurchaseShelf {

    /** One bought line: the store book and the format it was bought in. */
    public record Bought(Book book, BookFormat format) {
    }

    private final JdbcTemplate jdbc;
    private final WorkStore works;
    private final BookRepository books;
    private final Clock clock;

    PurchaseShelf(JdbcTemplate jdbc, WorkStore works, BookRepository books, Clock clock) {
        this.jdbc = jdbc;
        this.works = works;
        this.books = books;
        this.clock = clock;
    }

    /**
     * Shelves the books of a confirmed order (runs inside the caller's transaction).
     * Returns the titles that were added, or whose copy changed (say, a paper copy you
     * now also own as an e-book).
     */
    public List<String> shelve(long userId, List<Bought> bought, boolean markNew) {
        Map<Long, String> ownership = new LinkedHashMap<>();
        Map<Long, Book> byId = new LinkedHashMap<>();
        for (Bought b : bought) {
            byId.putIfAbsent(b.book().getId(), b.book());
            String copy = b.format() == BookFormat.EBOOK ? "DIGITAL" : "PHYSICAL";
            ownership.merge(b.book().getId(), copy, PurchaseShelf::merge);
        }
        List<String> changed = new ArrayList<>();
        Timestamp now = Timestamp.from(clock.instant());
        for (var e : ownership.entrySet()) {
            Book book = byId.get(e.getKey());
            if (place(userId, book, e.getValue(), markNew, now)) {
                changed.add(book.getTitle());
            }
        }
        return changed;
    }

    /**
     * Copies a reader's orders from before this feature onto their shelves, once. Later
     * orders are shelved as they're confirmed, so this never runs twice for anyone.
     */
    @Transactional
    public void syncPastPurchases(long userId) {
        if (!jdbc.queryForList("select 1 from library_purchase_sync where user_id = ?", Integer.class, userId).isEmpty()) {
            return;
        }
        List<Object[]> rows = jdbc.query("""
                select v.book_id, oi.format
                from order_items oi
                join orders o on o.id = oi.order_id
                join book_variants v on v.id = oi.variant_id
                where o.user_id = ? and o.status in ('CONFIRMED', 'COMPLETED')
                  and oi.fulfillment_status not in ('CANCELLED', 'RETURNED')
                order by o.created_at
                """, (rs, i) -> new Object[]{rs.getLong(1), rs.getString(2)}, userId);
        if (!rows.isEmpty()) {
            Map<Long, Book> found = new LinkedHashMap<>();
            books.findAllById(rows.stream().map(r -> (Long) r[0]).distinct().toList())
                    .forEach(b -> found.put(b.getId(), b));
            List<Bought> bought = rows.stream()
                    .filter(r -> found.containsKey((Long) r[0]))
                    .map(r -> new Bought(found.get((Long) r[0]), BookFormat.valueOf((String) r[1])))
                    .toList();
            shelve(userId, bought, false);
        }
        try {
            jdbc.update("insert into library_purchase_sync (user_id, synced_at) values (?, ?)",
                    userId, Timestamp.from(clock.instant()));
        } catch (DuplicateKeyException alreadySynced) {
            // another request synced at the same moment; its work stands
        }
    }

    private boolean place(long userId, Book book, String copy, boolean markNew, Timestamp now) {
        // already on the shelves? (added from the shop, or found by ISBN and linked to this book)
        List<Object[]> existing = jdbc.query("""
                select li.id, li.ownership from library_items li join works w on w.id = li.work_id
                where li.user_id = ? and w.book_id = ? order by li.id limit 1
                """, (rs, i) -> new Object[]{rs.getLong(1), rs.getString(2)}, userId, book.getId());
        if (!existing.isEmpty()) {
            long id = (Long) existing.get(0)[0];
            String before = (String) existing.get(0)[1];
            String after = merge(before, copy);
            if (after.equals(before)) {
                return false;
            }
            jdbc.update("update library_items set ownership = ?, is_new = (is_new or ?), updated_at = ? where id = ?",
                    after, markNew, now, id);
            return true;
        }
        long workId = works.storeWork(BookCard.from(book));
        try {
            jdbc.update("""
                    insert into library_items (user_id, work_id, status, ownership, added_via, is_new, created_at, updated_at)
                    values (?, ?, 'UNREAD', ?, 'PURCHASE', ?, ?, ?)
                    """, userId, workId, copy, markNew, now, now);
            return true;
        } catch (DuplicateKeyException race) {
            return false;
        }
    }

    /** What you own after adding one more copy: paper + digital = both. */
    static String merge(String before, String added) {
        if (before == null || before.equals("NONE") || before.equals(added)) {
            return added;
        }
        return "BOTH";
    }
}
