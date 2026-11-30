package com.bookmarked.collection;

import java.util.Arrays;
import java.util.List;

/** Author names are stored one per line (names can contain commas). */
final class Authors {

    private Authors() {
    }

    static String join(List<String> authors) {
        if (authors == null || authors.isEmpty()) {
            return null;
        }
        return String.join("\n", authors.stream().map(String::strip).filter(a -> !a.isEmpty()).distinct().limit(10).toList());
    }

    static List<String> split(String stored) {
        return stored == null ? List.of() : Arrays.stream(stored.split("\n")).filter(a -> !a.isBlank()).toList();
    }
}
