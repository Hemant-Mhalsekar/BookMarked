package com.bookmarked.discovery.finder;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Is this result the book the reader asked for? Titles are compared without subtitles,
 * punctuation, accents or a leading article; authors match when they share a surname-sized
 * word ("Carroll, Lewis" and "Lewis Carroll"). A wrong "free copy" is worse than none, so
 * this is strict about titles.
 */
public final class FinderMatch {

    private FinderMatch() {
    }

    public static String title(String title) {
        if (title == null) {
            return "";
        }
        int cut = indexOfAny(title, ':', ';', '(');
        String main = cut > 0 ? title.substring(0, cut) : title;
        return plain(main).replaceFirst("^(the|a|an) ", "");
    }

    public static boolean sameTitle(String wanted, String found) {
        String a = title(wanted);
        String b = title(found);
        return !a.isEmpty() && a.equals(b);
    }

    /** True when no author was given, or the two share a name word of 3+ letters. */
    public static boolean sameAuthor(String wanted, List<String> found) {
        Set<String> want = words(wanted);
        if (want.isEmpty()) {
            return true;
        }
        if (found == null || found.isEmpty()) {
            return false;
        }
        return found.stream().map(FinderMatch::words).anyMatch(w -> w.stream().anyMatch(want::contains));
    }

    private static Set<String> words(String name) {
        if (name == null) {
            return Set.of();
        }
        return Arrays.stream(plain(name).split(" ")).filter(w -> w.length() >= 3).collect(Collectors.toSet());
    }

    private static String plain(String s) {
        String noAccents = Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return noAccents.toLowerCase(Locale.ROOT).replace('&', ' ').replaceAll("[^\\p{L}\\p{N}]+", " ").strip();
    }

    private static int indexOfAny(String s, char... chars) {
        int best = -1;
        for (char c : chars) {
            int i = s.indexOf(c);
            if (i > 0 && (best < 0 || i < best)) {
                best = i;
            }
        }
        return best;
    }
}
