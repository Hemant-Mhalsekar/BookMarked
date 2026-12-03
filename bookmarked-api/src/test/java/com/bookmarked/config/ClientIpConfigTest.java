package com.bookmarked.config;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ClientIpConfigTest {

    @Test
    void cloudflare_header_wins_when_trusted() {
        assertThat(ClientIpConfig.resolve("203.0.113.9", "1.1.1.1, 203.0.113.9, 172.70.1.1", "10.0.0.5", 0))
                .isEqualTo("203.0.113.9");
    }

    @Test
    void counts_from_the_right_so_a_made_up_first_entry_is_ignored() {
        // the client sent "1.1.1.1"; Cloudflare appended the real client; Render's proxy appended Cloudflare
        assertThat(ClientIpConfig.resolve(null, "1.1.1.1, 203.0.113.9, 172.70.1.1", "10.0.0.5", 2)).isEqualTo("203.0.113.9");
        // fewer entries than hops: the first one
        assertThat(ClientIpConfig.resolve(null, "203.0.113.9", "10.0.0.5", 2)).isEqualTo("203.0.113.9");
    }

    @Test
    void without_hops_keeps_the_first_entry_and_without_headers_the_socket() {
        assertThat(ClientIpConfig.resolve(null, "198.51.100.4, 10.0.0.1", "10.0.0.5", 0)).isEqualTo("198.51.100.4");
        assertThat(ClientIpConfig.resolve(null, null, "10.0.0.5", 2)).isEqualTo("10.0.0.5");
        assertThat(ClientIpConfig.resolve(null, "", "10.0.0.5", 0)).isEqualTo("10.0.0.5");
    }

    @Test
    void junk_in_the_headers_is_skipped() {
        assertThat(ClientIpConfig.resolve("<script>", "unknown, 2001:DB8::1", "10.0.0.5", 0)).isEqualTo("2001:db8::1");
        assertThat(ClientIpConfig.entries("a, , 300.1.1.1x, 192.0.2.1")).containsExactly("192.0.2.1");
    }
}
