package com.bookmarked.discovery;

import com.bookmarked.catalog.CatalogText;

import java.util.Optional;

/** ISBN helpers on top of the catalogue's checksum validation. */
public final class Isbns {

    private Isbns() {
    }

    /** A valid ISBN-10 or ISBN-13 (hyphens and spaces allowed), always returned as ISBN-13. */
    public static Optional<String> toIsbn13(String raw) {
        return CatalogText.normalizeIsbn(raw).map(i -> i.length() == 13 ? i : from10(i));
    }

    /** The ISBN-10 for a 978-prefixed ISBN-13, or empty (979 ISBNs have no ISBN-10). */
    public static Optional<String> toIsbn10(String isbn13) {
        if (isbn13 == null || isbn13.length() != 13 || !isbn13.startsWith("978")) {
            return Optional.empty();
        }
        String body = isbn13.substring(3, 12);
        int sum = 0;
        for (int i = 0; i < 9; i++) {
            sum += (body.charAt(i) - '0') * (10 - i);
        }
        int check = (11 - sum % 11) % 11;
        return Optional.of(body + (check == 10 ? "X" : String.valueOf(check)));
    }

    static String from10(String isbn10) {
        String body = "978" + isbn10.substring(0, 9);
        int sum = 0;
        for (int i = 0; i < 12; i++) {
            sum += (body.charAt(i) - '0') * (i % 2 == 0 ? 1 : 3);
        }
        return body + (10 - sum % 10) % 10;
    }
}
