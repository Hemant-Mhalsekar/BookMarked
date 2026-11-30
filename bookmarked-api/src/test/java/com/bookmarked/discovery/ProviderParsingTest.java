package com.bookmarked.discovery;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.hamcrest.Matchers.startsWith;

/** The providers against recorded-shape responses (no network). */
class ProviderParsingTest {

    private static final DiscoveryProperties PROPS = new DiscoveryProperties("BookMarked/test (dev@example.com)",
            Duration.ofHours(1), Duration.ofHours(1), new DiscoveryProperties.OpenLibrary(true, null),
            new DiscoveryProperties.GoogleBooks("test-key", null));

    private static final String OL_SEARCH = """
            {"numFound": 1, "docs": [{
              "key": "/works/OL893415W", "title": "Dune", "author_name": ["Frank Herbert"],
              "first_publish_year": 1965, "cover_i": 11481354, "number_of_pages_median": 612,
              "editions": {"numFound": 1, "docs": [{
                "key": "/books/OL26242482M", "title": "Dune", "isbn": ["0441172717", "9780441172719", "bad"],
                "publisher": ["Ace"], "publish_date": "1990", "cover_i": 11481354, "language": ["eng"]
              }]}
            }, {"key": "/authors/OL1A", "title": "not a work"}]}
            """;

    @Test
    void open_library_search_identifies_itself_and_maps_the_matched_edition() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        OpenLibraryProvider ol = new OpenLibraryProvider(true, OpenLibraryProvider.client(PROPS, builder));
        server.expect(requestTo(startsWith("https://openlibrary.org/search.json")))
                .andExpect(queryParam("title", "dune"))
                .andExpect(header("User-Agent", "BookMarked/test (dev@example.com)"))
                .andRespond(withSuccess(OL_SEARCH, MediaType.APPLICATION_JSON));

        var books = ol.search("dune", BookMetadataProvider.Field.TITLE, 10);
        assertThat(books).hasSize(1);
        ExternalBook dune = books.get(0);
        assertThat(dune.ref()).isEqualTo("OL893415W");
        assertThat(dune.authors()).containsExactly("Frank Herbert");
        assertThat(dune.isbn13()).isEqualTo("9780441172719");
        assertThat(dune.isbn10()).isEqualTo("0441172717");
        assertThat(dune.publisher()).isEqualTo("Ace");
        assertThat(dune.firstPublishYear()).isEqualTo(1965);
        assertThat(dune.coverUrl()).isEqualTo("https://covers.openlibrary.org/b/id/11481354-M.jpg");
        assertThat(dune.infoUrl()).isEqualTo("https://openlibrary.org/works/OL893415W");
        server.verify();
    }

    @Test
    void open_library_failures_become_unavailable_and_bad_refs_are_not_requested() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        OpenLibraryProvider ol = new OpenLibraryProvider(true, OpenLibraryProvider.client(PROPS, builder));
        server.expect(requestTo(startsWith("https://openlibrary.org/search.json"))).andRespond(withServerError());
        assertThatThrownBy(() -> ol.byIsbn("9780441172719"))
                .isInstanceOf(BookMetadataProvider.ProviderUnavailableException.class);
        assertThat(ol.byRef("../../etc")).isEmpty();
        assertThat(ol.byRef("OL1M")).isEmpty();
        server.verify();
    }

    @Test
    void google_books_maps_identifiers_and_forces_https_covers() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        GoogleBooksProvider google = new GoogleBooksProvider("test-key", GoogleBooksProvider.client(PROPS, builder));
        server.expect(requestTo(startsWith("https://www.googleapis.com/books/v1/volumes")))
                .andExpect(queryParam("q", "isbn:9780441172719"))
                .andExpect(queryParam("key", "test-key"))
                .andRespond(withSuccess("""
                        {"items": [{"id": "B1hSG45JCX4C", "volumeInfo": {
                          "title": "Dune", "authors": ["Frank Herbert"], "publisher": "Penguin",
                          "publishedDate": "2005-08-02", "pageCount": 528, "language": "en",
                          "industryIdentifiers": [{"type": "ISBN_10", "identifier": "0441172717"},
                                                  {"type": "ISBN_13", "identifier": "9780441172719"}],
                          "imageLinks": {"thumbnail": "http://books.google.com/books/content?id=B1hSG45JCX4C"},
                          "canonicalVolumeLink": "https://books.google.com/books/about/Dune.html?id=B1hSG45JCX4C"}}]}
                        """, MediaType.APPLICATION_JSON));
        ExternalBook dune = google.byIsbn("9780441172719").orElseThrow();
        assertThat(dune.source()).isEqualTo("GOOGLE_BOOKS");
        assertThat(dune.isbn13()).isEqualTo("9780441172719");
        assertThat(dune.firstPublishYear()).isEqualTo(2005);
        assertThat(dune.coverUrl()).startsWith("https://books.google.com/");
        assertThat(dune.infoUrl()).startsWith("https://books.google.com/");
        server.verify();
    }

    @Test
    void google_books_is_off_without_a_key() {
        GoogleBooksProvider google = new GoogleBooksProvider("", RestClient.create());
        assertThat(google.enabled()).isFalse();
        assertThat(google.search("dune", BookMetadataProvider.Field.ANY, 5)).isEmpty();
    }
}
