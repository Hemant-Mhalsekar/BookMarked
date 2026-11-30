package com.bookmarked.discovery;

import java.util.List;

/**
 * One book as an external metadata source describes it. {@code ref} identifies it at
 * that source (an Open Library work id such as OL45804W, or a Google Books volume id);
 * the ISBNs, publisher and date belong to the edition the source matched.
 */
public record ExternalBook(
        String source,
        String ref,
        String title,
        String subtitle,
        List<String> authors,
        String publisher,
        String publishedDate,
        Integer firstPublishYear,
        Integer pageCount,
        String language,
        String isbn13,
        String isbn10,
        String coverUrl,
        String description,
        String infoUrl) {
}
