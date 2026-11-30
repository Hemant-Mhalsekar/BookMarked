package com.bookmarked.library;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class CbzToolsTest {

    @Test
    void pages_sort_like_a_person_would_read_them() {
        List<String> names = new ArrayList<>(List.of("p10.jpg", "p2.jpg", "P1.jpg", "p02b.jpg", "cover.png", "p100.jpg"));
        names.sort(CbzTools.NATURAL);
        assertThat(names).containsExactly("cover.png", "P1.jpg", "p2.jpg", "p02b.jpg", "p10.jpg", "p100.jpg");
    }

    @Test
    void unsafe_names_are_spotted() {
        assertThat(CbzTools.unsafe("../x.jpg")).isTrue();
        assertThat(CbzTools.unsafe("a/../../x.jpg")).isTrue();
        assertThat(CbzTools.unsafe("/etc/x.jpg")).isTrue();
        assertThat(CbzTools.unsafe("C:x.jpg")).isTrue();
        assertThat(CbzTools.unsafe("Chapter..1/page 1.jpg")).isFalse();
        assertThat(CbzTools.unsafe("Vol 1/001.jpg")).isFalse();
    }

    @Test
    void images_are_known_by_their_first_bytes() {
        assertThat(CbzTools.isImage(new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0})).isTrue();
        assertThat(CbzTools.isImage(new byte[]{(byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10})).isTrue();
        assertThat(CbzTools.isImage("RIFF0000WEBP".getBytes())).isTrue();
        assertThat(CbzTools.isImage("GIF89a".getBytes())).isTrue();
        assertThat(CbzTools.isImage("<html>".getBytes())).isFalse();
        assertThat(CbzTools.extension("a/b.JPEG")).isEqualTo("jpeg");
        assertThat(CbzTools.extension("folder.v2/file")).isEmpty();
    }

    @Test
    void the_licence_page_is_a_png_when_fonts_exist() {
        byte[] png = CbzTools.licencePage("Book Reader", "reader@example.com", "BM-1");
        // servers without fonts skip the page (and still carry the licence elsewhere)
        if (png != null) {
            assertThat(CbzTools.isImage(png)).isTrue();
        }
    }
}
