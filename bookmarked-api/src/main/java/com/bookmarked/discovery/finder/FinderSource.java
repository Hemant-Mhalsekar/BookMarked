package com.bookmarked.discovery.finder;

import java.util.List;

/** A place that may have the book. Thrown {@link Unavailable} means "didn't answer", not "no results". */
public interface FinderSource {

    String label();

    boolean enabled();

    List<FinderOption> find(String title, String author);

    public final class Unavailable extends RuntimeException {
        public Unavailable(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
