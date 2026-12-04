package com.bookmarked.discovery;

import com.bookmarked.catalog.CategoryRepository;
import com.bookmarked.common.RateLimitService;
import com.bookmarked.mail.MailService;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.mysql.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Discover (store first, then external sources) and My Library collection, with the
 * Open Library provider replaced by a mock so no network is used.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
@TestPropertySource(properties = {
        "app.seed.demo-catalog=false",
        "app.seed.super-admin-email=admin@discover.test",
        "app.seed.super-admin-password=Admin@12345",
        "app.seed.super-admin-phone=9000000016",
        "app.cookie.secure=false"
})
class DiscoveryAndCollectionIntegrationTest {

    private static final AtomicInteger SERIAL = new AtomicInteger(100);

    @Container
    @ServiceConnection
    static MySQLContainer mysql = new MySQLContainer("mysql:8.4");

    @Autowired
    MockMvc mvc;
    @Autowired
    ObjectMapper json;
    @Autowired
    CategoryRepository categories;
    @Autowired
    org.springframework.jdbc.core.JdbcTemplate jdbc;

    @MockitoBean
    OpenLibraryProvider openLibrary;
    @MockitoBean
    com.bookmarked.discovery.finder.GutenbergSource gutenberg;
    @MockitoBean
    com.bookmarked.discovery.finder.OpenLibraryLending lending;
    @MockitoBean
    MailService mail;
    @MockitoBean
    RateLimitService rateLimit;

    private String admin;

    @BeforeEach
    void setUp() throws Exception {
        when(openLibrary.id()).thenReturn("OPEN_LIBRARY");
        when(openLibrary.label()).thenReturn("Open Library");
        when(openLibrary.enabled()).thenReturn(true);
        admin = login("admin@discover.test", "Admin@12345");
    }

    @Test
    void search_shows_the_store_first_then_external_books_marked_when_sold_here() throws Exception {
        String sold = isbn13(4100);
        storeBook("Quillmere Chronicles", sold);
        when(openLibrary.search(eq("quillmere"), eq(BookMetadataProvider.Field.ANY), anyInt())).thenReturn(List.of(
                book("OL101W", "Quillmere Chronicles", sold),
                book("OL102W", "Quillmere: A Companion", isbn13(4101))));

        mvc.perform(get("/api/discover/search").param("q", "quillmere")).andExpect(status().isOk())
                .andExpect(jsonPath("$.store[0].book.title").value("Quillmere Chronicles"))
                .andExpect(jsonPath("$.externalSource").value("Open Library"))
                .andExpect(jsonPath("$.external[0].storeSlug").value("quillmere-chronicles"))
                .andExpect(jsonPath("$.external[1].storeSlug").doesNotExist())
                .andExpect(jsonPath("$.external[1].book.ref").value("OL102W"));

        mvc.perform(get("/api/discover/search").param("q", "x")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/discover/search").param("q", "123").param("field", "isbn"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_ISBN"));
        mvc.perform(get("/api/discover/search").param("q", "dune").param("field", "colour"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_FIELD"));
    }

    @Test
    void an_unreachable_source_is_reported_without_failing_the_search() throws Exception {
        when(openLibrary.search(eq("tarnwick"), any(), anyInt()))
                .thenThrow(new BookMetadataProvider.ProviderUnavailableException("down", null));
        mvc.perform(get("/api/discover/search").param("q", "tarnwick")).andExpect(status().isOk())
                .andExpect(jsonPath("$.unavailable[0]").value("Open Library"))
                .andExpect(jsonPath("$.external").isEmpty());
    }

    @Test
    void staff_find_covers_by_title_and_author_with_the_same_title_first() throws Exception {
        ExternalBook other = new ExternalBook("OPEN_LIBRARY", "OL901W", "Lanterns: A Study Guide", null, List.of("Someone Else"),
                null, null, 2001, null, null, null, null, "https://covers.openlibrary.org/b/id/901-M.jpg", null, null);
        ExternalBook noCover = new ExternalBook("OPEN_LIBRARY", "OL902W", "The Lantern Keeper", null, List.of("Imogen Vale"),
                null, null, 2010, null, null, null, null, null, null, null);
        ExternalBook same = new ExternalBook("OPEN_LIBRARY", "OL903W", "The Lantern Keeper", null, List.of("Imogen Vale"),
                null, null, 2012, null, null, null, null, "https://covers.openlibrary.org/b/id/903-M.jpg", null, null);
        when(openLibrary.search(eq("Lantern Keeper: A Novel Imogen Vale"), eq(BookMetadataProvider.Field.ANY), anyInt()))
                .thenReturn(List.of(other, noCover, same));

        mvc.perform(bearer(admin, get("/api/admin/books/cover-candidates"))
                        .param("title", "Lantern Keeper: A Novel").param("author", "Imogen Vale"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.candidates.length()").value(2))
                .andExpect(jsonPath("$.candidates[0].coverUrl").value("https://covers.openlibrary.org/b/id/903-L.jpg"))
                .andExpect(jsonPath("$.candidates[0].previewUrl").value("https://covers.openlibrary.org/b/id/903-M.jpg"))
                .andExpect(jsonPath("$.candidates[0].sameTitle").value(true))
                .andExpect(jsonPath("$.candidates[1].sameTitle").value(false));
        // staff only
        mvc.perform(get("/api/admin/books/cover-candidates").param("title", "Lantern Keeper"))
                .andExpect(status().isUnauthorized());
        mvc.perform(bearer(admin, get("/api/admin/books/cover-candidates")).param("title", "x"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void series_keep_a_reading_order_and_suggest_the_next_book() throws Exception {
        long first = storeBookId(storeBook("Lantern Tides One", isbn13(4701)));
        long second = storeBookId(storeBook("Lantern Tides Two", isbn13(4702)));
        long third = storeBookId(storeBook("Lantern Tides Three", isbn13(4703)));
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("name", "The Lantern Tides");
        body.put("description", "A seaside trilogy.");
        body.put("books", List.of(Map.of("bookId", first, "label", "1"), Map.of("bookId", second), Map.of("bookId", third)));
        JsonNode created = json.readTree(mvc.perform(bearer(admin, post("/api/admin/series"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        assertThat(created.get("slug").asText()).isEqualTo("the-lantern-tides");
        assertThat(created.get("books")).hasSize(3);

        // readers: the series page and "Book 2 of 3" on the book
        mvc.perform(get("/api/series/the-lantern-tides")).andExpect(status().isOk())
                .andExpect(jsonPath("$.books.length()").value(3))
                .andExpect(jsonPath("$.books[0].label").value("1"))
                .andExpect(jsonPath("$.books[1].number").value(2))
                .andExpect(jsonPath("$.books[2].book.title").value("Lantern Tides Three"));
        String secondSlug = created.get("books").get(1).get("title").asText().toLowerCase().replace(' ', '-');
        mvc.perform(get("/api/books/" + secondSlug + "/series")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("The Lantern Tides"))
                .andExpect(jsonPath("$[0].number").value(2))
                .andExpect(jsonPath("$[0].total").value(3));
        mvc.perform(get("/api/series/nope")).andExpect(status().isNotFound());

        // finishing the first book puts the second at the top of "Picked for you"
        Reader r = reader();
        add(r, Map.of("bookId", first, "status", "COMPLETED"), 201);
        mvc.perform(as(r, get("/api/discover/for-you"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.personal").value(true))
                .andExpect(jsonPath("$.picks[0].book.id").value(second))
                .andExpect(jsonPath("$.picks[0].reason").value("Next in The Lantern Tides"));

        // staff only; a book can't be in the same series twice
        mvc.perform(as(r, get("/api/admin/series"))).andExpect(status().isForbidden());
        body.put("books", List.of(Map.of("bookId", first), Map.of("bookId", first)));
        mvc.perform(bearer(admin, put("/api/admin/series/" + created.get("id").asLong()))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("DUPLICATE_BOOK"));
        mvc.perform(bearer(admin, delete("/api/admin/series/" + created.get("id").asLong()))).andExpect(status().isNoContent());
        mvc.perform(get("/api/series/the-lantern-tides")).andExpect(status().isNotFound());
    }

    @Test
    void readers_type_in_books_no_catalogue_knows_and_only_they_see_them() throws Exception {
        Reader r = reader();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("title", "  Grandmother's Recipe Book ");
        body.put("authors", List.of("Kamala Rao"));
        body.put("year", 1987);
        body.put("publisher", "Printed at home");
        body.put("pages", 96);
        body.put("status", "READING");
        body.put("ownership", "PHYSICAL");
        JsonNode created = json.readTree(mvc.perform(as(r, post("/api/library/items/manual"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        JsonNode item = created.get("item");
        long id = item.get("id").asLong();
        assertThat(item.get("work").get("title").asText()).isEqualTo("Grandmother's Recipe Book");
        assertThat(item.get("work").get("source").asText()).isEqualTo("MANUAL");
        assertThat(item.get("work").get("firstPublishedYear").asInt()).isEqualTo(1987);
        assertThat(item.get("edition").get("publisher").asText()).isEqualTo("Printed at home");
        assertThat(item.get("edition").get("pageCount").asInt()).isEqualTo(96);
        assertThat(item.get("addedVia").asText()).isEqualTo("MANUAL");
        assertThat(item.get("status").asText()).isEqualTo("READING");

        // typing it again finds the one already there
        body.put("title", "grandmother's recipe book");
        mvc.perform(as(r, post("/api/library/items/manual")).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.created").value(false))
                .andExpect(jsonPath("$.item.id").value(id));

        // fixing the details
        body.put("title", "Grandmother's Kitchen");
        body.put("pages", 104);
        mvc.perform(as(r, put("/api/library/items/" + id + "/book")).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.work.title").value("Grandmother's Kitchen"))
                .andExpect(jsonPath("$.edition.pageCount").value(104));

        // nobody else sees or edits it
        Reader other = reader();
        mvc.perform(as(other, get("/api/library/items/" + id))).andExpect(status().isNotFound());
        mvc.perform(as(other, put("/api/library/items/" + id + "/book")).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body))).andExpect(status().isNotFound());

        // a title is needed, and books from a catalogue can't be rewritten
        mvc.perform(as(r, post("/api/library/items/manual")).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("title", " ")))).andExpect(status().isBadRequest());
        long storeId = storeBookId(storeBook("Manual Neighbour", isbn13(4801)));
        long fromStore = add(r, Map.of("bookId", storeId), 201).get("item").get("id").asLong();
        mvc.perform(as(r, put("/api/library/items/" + fromStore + "/book")).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("NOT_EDITABLE"));

        // removing it from the shelves deletes the typed-in book too
        mvc.perform(as(r, delete("/api/library/items/" + id))).andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("select count(*) from works where source = 'MANUAL' and title = ?",
                Integer.class, "Grandmother's Kitchen")).isZero();
    }

    @Test
    void book_finder_lists_the_shop_then_free_copies_and_says_what_didnt_answer() throws Exception {
        long store = storeBookId(storeBook("Lantern Finder", isbn13(4901)));
        when(gutenberg.enabled()).thenReturn(true);
        when(gutenberg.label()).thenReturn("Project Gutenberg");
        when(gutenberg.find("Lantern Finder", "Imogen Vale")).thenReturn(List.of(new com.bookmarked.discovery.finder.FinderOption(
                "FREE", "Project Gutenberg", "Lantern Finder", "Imogen Vale", "https://www.gutenberg.org/ebooks/1",
                null, "EPUB", null, null, "Public domain in the US; check the rules where you live")));
        when(lending.enabled()).thenReturn(true);
        when(lending.label()).thenReturn("Open Library");
        when(lending.find(any(), any())).thenThrow(new com.bookmarked.discovery.finder.FinderSource.Unavailable("down", null));

        mvc.perform(get("/api/discover/finder").param("title", "  Lantern   Finder ").param("author", "Imogen Vale"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Lantern Finder"))
                .andExpect(jsonPath("$.options[0].kind").value("SHOP"))
                .andExpect(jsonPath("$.options[0].url").value(org.hamcrest.Matchers.startsWith("/book/")))
                .andExpect(jsonPath("$.options[1].kind").value("FREE"))
                .andExpect(jsonPath("$.options[1].source").value("Project Gutenberg"))
                .andExpect(jsonPath("$.unavailable[0]").value("Open Library"))
                .andExpect(jsonPath("$.pricesAvailable").value(false))
                .andExpect(jsonPath("$.checkedAt").exists());
        assertThat(store).isPositive();
        mvc.perform(get("/api/discover/finder").param("title", "x")).andExpect(status().isBadRequest());
    }

    @Test
    void isbn_lookup_checks_the_store_then_external_sources() throws Exception {
        String sold = isbn13(4200);
        storeBook("Lanternfall", sold);
        String external = isbn13(4201);
        when(openLibrary.byIsbn(external)).thenReturn(Optional.of(book("OL201W", "Harbour of Glass", external)));
        when(openLibrary.byIsbn(isbn13(4202))).thenReturn(Optional.empty());

        mvc.perform(get("/api/discover/isbn/" + sold)).andExpect(status().isOk())
                .andExpect(jsonPath("$.storeBook.book.title").value("Lanternfall"));
        // an ISBN-10 is accepted and answered as ISBN-13
        String isbn10 = Isbns.toIsbn10(external).orElseThrow();
        mvc.perform(get("/api/discover/isbn/" + isbn10)).andExpect(status().isOk())
                .andExpect(jsonPath("$.isbn13").value(external))
                .andExpect(jsonPath("$.storeBook").doesNotExist())
                .andExpect(jsonPath("$.external.book.title").value("Harbour of Glass"));
        mvc.perform(get("/api/discover/isbn/" + isbn13(4202))).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("BOOK_NOT_FOUND"));
        mvc.perform(get("/api/discover/isbn/9780306406158")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("INVALID_ISBN"));
    }

    @Test
    void readers_build_a_private_library_from_scans_searches_and_the_store() throws Exception {
        Reader reader = reader();
        Reader other = reader();
        String scanned = isbn13(4300);
        when(openLibrary.byIsbn(scanned)).thenReturn(Optional.of(book("OL301W", "The Salt Orchard", scanned)));
        when(openLibrary.byRef("OL302W")).thenReturn(Optional.of(book("OL302W", "Nine Bridges", isbn13(4302))));
        long storeId = storeBookId(storeBook("Paper Lanterns", isbn13(4303)));

        // scanned off the shelf: owned, not started
        JsonNode first = add(reader, Map.of("isbn", scanned, "ownership", "physical", "via", "scan"), 201);
        long scannedId = first.get("item").get("id").asLong();
        assertThat(first.get("item").get("status").asText()).isEqualTo("UNREAD");
        assertThat(first.get("item").get("edition").get("isbn13").asText()).isEqualTo(scanned);
        // adding again doesn't duplicate
        JsonNode again = add(reader, Map.of("isbn", scanned), 200);
        assertThat(again.get("created").asBoolean()).isFalse();
        assertThat(again.get("item").get("id").asLong()).isEqualTo(scannedId);

        // from a search result, and from the store
        long refId = add(reader, Map.of("source", "OPEN_LIBRARY", "ref", "OL302W"), 201).get("item").get("id").asLong();
        JsonNode fromStore = add(reader, Map.of("bookId", storeId, "via", "store"), 201);
        assertThat(fromStore.get("item").get("work").get("storeSlug").asText()).isEqualTo("paper-lanterns");
        assertThat(fromStore.get("item").get("status").asText()).isEqualTo("WANT_TO_READ");

        // the same scanned book is the same shared work for another reader, but their own entry
        add(other, Map.of("isbn", scanned, "status", "completed"), 201);

        // filters and stats
        mvc.perform(as(reader, get("/api/library/items")).param("ownership", "physical"))
                .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].id").value((int) scannedId));
        mvc.perform(as(reader, get("/api/library/items"))).andExpect(jsonPath("$.length()").value(3));
        mvc.perform(as(reader, get("/api/library/items/stats")))
                .andExpect(jsonPath("$.total").value(3)).andExpect(jsonPath("$.wantToRead").value(2))
                .andExpect(jsonPath("$.physical").value(1));

        // progress starts reading; completing sets 100% and a finish date; rating 0 clears
        mvc.perform(patchItem(reader, refId, Map.of("progressPercent", 40))).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("READING")).andExpect(jsonPath("$.startedAt").exists());
        mvc.perform(patchItem(reader, refId, Map.of("status", "completed", "rating", 5, "notes", "Loved the ending")))
                .andExpect(jsonPath("$.progressPercent").value(100)).andExpect(jsonPath("$.finishedAt").exists())
                .andExpect(jsonPath("$.rating").value(5));
        mvc.perform(patchItem(reader, refId, Map.of("rating", 0))).andExpect(jsonPath("$.rating").doesNotExist());
        mvc.perform(patchItem(reader, refId, Map.of("status", "lost"))).andExpect(status().isBadRequest());

        // search now knows what's in this reader's library
        when(openLibrary.search(eq("salt orchard"), any(), anyInt()))
                .thenReturn(List.of(book("OL301W", "The Salt Orchard", scanned)));
        mvc.perform(as(reader, get("/api/discover/search")).param("q", "salt orchard"))
                .andExpect(jsonPath("$.external[0].libraryItemId").value((int) scannedId));

        // nobody else can see, change or remove it
        mvc.perform(as(other, get("/api/library/items/" + scannedId))).andExpect(status().isNotFound());
        mvc.perform(patchItem(other, scannedId, Map.of("status", "reading"))).andExpect(status().isNotFound());
        mvc.perform(as(other, delete("/api/library/items/" + scannedId))).andExpect(status().isNotFound());
        mvc.perform(get("/api/library/items")).andExpect(status().isUnauthorized());
        mvc.perform(bearer(admin, get("/api/library/items"))).andExpect(status().isForbidden());

        // exactly one way to name the book
        add(reader, Map.of("isbn", scanned, "bookId", storeId), 400);
        add(reader, Map.of(), 400);

        mvc.perform(as(reader, delete("/api/library/items/" + scannedId))).andExpect(status().isNoContent());
        mvc.perform(as(reader, get("/api/library/items"))).andExpect(jsonPath("$.length()").value(2));
        // purchased e-books are a separate list and still answer
        mvc.perform(as(reader, get("/api/library"))).andExpect(status().isOk()).andExpect(jsonPath("$").isArray());
    }

    // ------------------------------------------------------------------

    private record Reader(String token) {
    }

    private Reader reader() throws Exception {
        int n = SERIAL.incrementAndGet();
        String email = "reader" + n + "@discover.test";
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("fullName", "Shelf Reader", "email", email,
                        "phone", "98763" + String.format("%05d", n), "password", "Str0ng@Pass"))))
                .andExpect(status().isCreated());
        return new Reader(login(email, "Str0ng@Pass"));
    }

    private JsonNode add(Reader r, Map<String, ?> body, int expected) throws Exception {
        return json.readTree(mvc.perform(as(r, post("/api/library/items")).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)))
                .andExpect(status().is(expected)).andReturn().getResponse().getContentAsString());
    }

    private MockHttpServletRequestBuilder patchItem(Reader r, long id, Map<String, ?> body) throws Exception {
        return as(r, patch("/api/library/items/" + id)).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body));
    }

    private static ExternalBook book(String ref, String title, String isbn13) {
        return new ExternalBook("OPEN_LIBRARY", ref, title, null, List.of("Imogen Vale"), "Harbour Press", "2019", 2019,
                320, "eng", isbn13, Isbns.toIsbn10(isbn13).orElse(null),
                "https://covers.openlibrary.org/b/id/1-M.jpg", null, "https://openlibrary.org/works/" + ref);
    }

    /** A valid ISBN-13 in a range no other test uses (979 would have no ISBN-10). */
    private static String isbn13(int n) {
        String base = String.format("9781%08d", n);
        int sum = 0;
        for (int i = 0; i < 12; i++) {
            sum += (base.charAt(i) - '0') * (i % 2 == 0 ? 1 : 3);
        }
        return base + (10 - sum % 10) % 10;
    }

    private JsonNode storeBook(String title, String isbn) throws Exception {
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("format", "PAPERBACK");
        v.put("isbn", isbn);
        v.put("mrp", "500");
        v.put("sellingPrice", "400");
        v.put("stock", 5);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("title", title);
        body.put("authors", List.of("Imogen Vale"));
        body.put("categoryIds", List.of(categories.findBySlug("fiction").orElseThrow().getId()));
        body.put("variants", List.of(v));
        return json.readTree(mvc.perform(bearer(admin, post("/api/admin/books"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
    }

    private static long storeBookId(JsonNode created) {
        return created.get("id").asLong();
    }

    private static MockHttpServletRequestBuilder as(Reader r, MockHttpServletRequestBuilder b) {
        return bearer(r.token(), b);
    }

    private static MockHttpServletRequestBuilder bearer(String token, MockHttpServletRequestBuilder b) {
        return b.header("Authorization", "Bearer " + token);
    }

    private String login(String identifier, String password) throws Exception {
        String res = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("identifier", identifier, "password", password))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(res).get("accessToken").asText();
    }
}
