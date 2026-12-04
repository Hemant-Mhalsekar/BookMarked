package com.bookmarked.mail;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class MailServiceReservedTest {

    @Test
    void reserved_domains_are_never_mailed() {
        assertThat(MailService.reserved("demo.reader@example.com")).isTrue();
        assertThat(MailService.reserved("someone@shop.test")).isTrue();
        assertThat(MailService.reserved("x@EXAMPLE.ORG")).isTrue();
        assertThat(MailService.reserved(null)).isTrue();
        assertThat(MailService.reserved("reader@gmail.com")).isFalse();
        assertThat(MailService.reserved("me@examples.com")).isFalse();
    }
}
