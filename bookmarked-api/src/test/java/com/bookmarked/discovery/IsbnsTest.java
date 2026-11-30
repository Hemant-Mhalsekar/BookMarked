package com.bookmarked.discovery;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class IsbnsTest {

    @Test
    void converts_isbn10_to_13_and_back() {
        assertThat(Isbns.toIsbn13("0-306-40615-2")).contains("9780306406157");
        assertThat(Isbns.toIsbn13("978-0-306-40615-7")).contains("9780306406157");
        assertThat(Isbns.toIsbn10("9780306406157")).contains("0306406152");
        assertThat(Isbns.toIsbn13("080442957X")).contains("9780804429573");
        assertThat(Isbns.toIsbn10("9780804429573")).contains("080442957X");
    }

    @Test
    void rejects_bad_checksums_and_979_has_no_isbn10() {
        assertThat(Isbns.toIsbn13("9780306406158")).isEmpty();
        assertThat(Isbns.toIsbn13("0306406153")).isEmpty();
        assertThat(Isbns.toIsbn13("not an isbn")).isEmpty();
        assertThat(Isbns.toIsbn10("9791034304520")).isEmpty();
    }
}
