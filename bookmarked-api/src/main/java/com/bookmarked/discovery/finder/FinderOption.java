package com.bookmarked.discovery.finder;

import java.math.BigDecimal;

/**
 * One place to get a book. {@code kind}: SHOP (BookMarked), FREE (legal free copy),
 * BORROW (free library loan) or BUY (another seller, price from its official API).
 */
public record FinderOption(String kind, String source, String title, String authors, String url, String downloadUrl,
                           String format, BigDecimal price, String currency, String note) {

    public static final String SHOP = "SHOP";
    public static final String FREE = "FREE";
    public static final String BORROW = "BORROW";
    public static final String BUY = "BUY";
}
