package com.bookmarked.banner;

import com.bookmarked.catalog.CategoryRepository;
import com.bookmarked.common.RateLimitService;
import com.bookmarked.mail.MailService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Hero banners (schedule, order, safe links), the one-call home page, and request ids. */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
@TestPropertySource(properties = {
        "app.seed.demo-catalog=false",
        "app.seed.super-admin-email=admin@banners.test",
        "app.seed.super-admin-password=Admin@12345",
        "app.seed.super-admin-phone=9000000015",
        "app.cookie.secure=false"
})
class BannerAndHomeIntegrationTest {

    @Container
    @ServiceConnection
    static MySQLContainer<?> mysql = new MySQLContainer<>("mysql:8.4");

    @Autowired
    MockMvc mvc;
    @Autowired
    ObjectMapper json;
    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    CategoryRepository categories;

    @MockitoBean
    MailService mail;
    @MockitoBean
    RateLimitService rateLimit;

    @Test
    void banners_follow_their_schedule_and_order_and_reject_unsafe_links() throws Exception {
        String admin = login("admin@banners.test", "Admin@12345");
        Instant now = Instant.now();

        mvc.perform(banner(admin, post("/api/admin/banners"), "http://cdn.example.com/a.jpg", null, null, null, 0, true))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_IMAGE_URL"));
        mvc.perform(banner(admin, post("/api/admin/banners"), "https://cdn.example.com/a.jpg", "javascript:alert(1)", null, null, 0, true))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_LINK"));
        mvc.perform(banner(admin, post("/api/admin/banners"), "https://cdn.example.com/a.jpg", "//evil.example.com", null, null, 0, true))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_LINK"));
        mvc.perform(banner(admin, post("/api/admin/banners"), "https://cdn.example.com/a.jpg", "/books",
                        now.plus(2, ChronoUnit.DAYS), now.plus(1, ChronoUnit.DAYS), 0, true))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_SCHEDULE"));

        long second = id(mvc.perform(banner(admin, post("/api/admin/banners"), "https://cdn.example.com/second.jpg",
                "/books?sort=newest", null, null, 2, true)).andExpect(status().isCreated()));
        long first = id(mvc.perform(banner(admin, post("/api/admin/banners"), "https://cdn.example.com/first.jpg",
                "https://example.com/sale", now.minus(1, ChronoUnit.DAYS), now.plus(1, ChronoUnit.DAYS), 1, true))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.live").value(true)));
        long later = id(mvc.perform(banner(admin, post("/api/admin/banners"), "https://cdn.example.com/later.jpg",
                null, now.plus(3, ChronoUnit.DAYS), null, 0, true))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.live").value(false)));
        long hidden = id(mvc.perform(banner(admin, post("/api/admin/banners"), "https://cdn.example.com/hidden.jpg",
                null, null, null, 0, false)).andExpect(status().isCreated()));

        JsonNode live = json.readTree(mvc.perform(get("/api/banners")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertThat(live.findValuesAsText("id")).containsExactly(String.valueOf(first), String.valueOf(second));
        assertThat(json.readTree(mvc.perform(bearer(admin, get("/api/admin/banners"))).andReturn().getResponse()
                .getContentAsString()).findValuesAsText("id")).hasSize(4);

        // turning the hidden one on puts it first (order 0); deleting removes it
        mvc.perform(banner(admin, put("/api/admin/banners/" + hidden), "https://cdn.example.com/hidden.jpg", null,
                null, null, 0, true)).andExpect(status().isOk()).andExpect(jsonPath("$.live").value(true));
        mvc.perform(get("/api/banners")).andExpect(jsonPath("$[0].id").value((int) hidden));
        mvc.perform(bearer(admin, delete("/api/admin/banners/" + hidden))).andExpect(status().isNoContent());
        mvc.perform(bearer(admin, delete("/api/admin/banners/" + hidden))).andExpect(status().isNotFound());
        mvc.perform(get("/api/banners")).andExpect(jsonPath("$[0].id").value((int) first));
        assertThat(later).isPositive();

        // only BANNER_MANAGE may manage them
        String customer = customer();
        mvc.perform(bearer(customer, get("/api/admin/banners"))).andExpect(status().isForbidden());
    }

    @Test
    void the_home_page_comes_in_one_call_with_best_sellers_from_real_sales() throws Exception {
        String admin = login("admin@banners.test", "Admin@12345");
        long popular = book(admin, "Home Popular", "9780306406164");
        book(admin, "Home Quiet", "9780306406171");
        sell(popular, 3);

        JsonNode home = json.readTree(mvc.perform(get("/api/home")).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("max-age=60")))
                .andReturn().getResponse().getContentAsString());
        for (String row : List.of("banners", "featured", "newArrivals", "bestSellers", "topRated", "ebooks")) {
            assertThat(home.has(row)).as(row).isTrue();
        }
        assertThat(home.get("bestSellers").get(0).get("title").asText()).isEqualTo("Home Popular");
        assertThat(home.get("bestSellers")).hasSize(1);
        assertThat(home.get("newArrivals").findValuesAsText("title")).contains("Home Popular", "Home Quiet");
    }

    @Test
    void every_response_carries_a_request_id_and_errors_quote_it() throws Exception {
        String id = mvc.perform(get("/api/categories")).andExpect(status().isOk())
                .andExpect(header().exists("X-Request-Id")).andReturn().getResponse().getHeader("X-Request-Id");
        assertThat(id).matches("[a-f0-9]{16}");

        mvc.perform(get("/api/books/no-such-book").header("X-Request-Id", "trace-abc-12345"))
                .andExpect(status().isNotFound())
                .andExpect(header().string("X-Request-Id", "trace-abc-12345"))
                .andExpect(jsonPath("$.requestId").value("trace-abc-12345"));
        // unsafe incoming ids are replaced, not echoed
        String replaced = mvc.perform(get("/api/categories").header("X-Request-Id", "bad id <script>"))
                .andReturn().getResponse().getHeader("X-Request-Id");
        assertThat(replaced).matches("[a-f0-9]{16}");
    }

    // ------------------------------------------------------------------

    private MockHttpServletRequestBuilder banner(String token, MockHttpServletRequestBuilder b, String image, String link,
                                                 Instant start, Instant end, int order, boolean active) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("imageUrl", image);
        body.put("title", "Big winter sale");
        body.put("link", link);
        body.put("startsAt", start == null ? null : start.toString());
        body.put("endsAt", end == null ? null : end.toString());
        body.put("displayOrder", order);
        body.put("active", active);
        return bearer(token, b).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
    }

    private long id(org.springframework.test.web.servlet.ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString()).get("id").asLong();
    }

    private long book(String admin, String title, String isbn) throws Exception {
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("format", "PAPERBACK");
        v.put("isbn", isbn);
        v.put("mrp", "500");
        v.put("sellingPrice", "400");
        v.put("stock", 20);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("title", title);
        body.put("authors", List.of("Home Author"));
        body.put("categoryIds", List.of(categories.findBySlug("fiction").orElseThrow().getId()));
        body.put("variants", List.of(v));
        JsonNode created = json.readTree(mvc.perform(bearer(admin, post("/api/admin/books"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        return created.get("variants").get(0).get("id").asLong();
    }

    /** A paid order for this variant, written directly (checkout itself is tested elsewhere). */
    private void sell(long variantId, int quantity) throws Exception {
        long userId = json.readTree(mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("fullName", "Home Buyer", "email", "buyer@banners.test",
                                "phone", "9876511111", "password", "Str0ng@Pass"))))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("id").asLong();
        Timestamp now = Timestamp.from(Instant.now());
        jdbc.update("""
                insert into orders (order_number, user_id, status, payment_method, payment_status, subtotal, total, created_at, updated_at)
                values ('BM-HOME-1', ?, 'CONFIRMED', 'ONLINE', 'PAID', 1200, 1200, ?, ?)
                """, userId, now, now);
        long orderId = jdbc.queryForObject("select id from orders where order_number = 'BM-HOME-1'", Long.class);
        jdbc.update("""
                insert into order_items (order_id, variant_id, title_snapshot, format, mrp, unit_price, quantity, fulfillment_status)
                values (?, ?, 'Home Popular', 'PAPERBACK', 500, 400, ?, 'PLACED')
                """, orderId, variantId, quantity);
    }

    private String customer() throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("fullName", "Banner Reader", "email", "reader@banners.test",
                        "phone", "9876522222", "password", "Str0ng@Pass")))).andExpect(status().isCreated());
        return login("reader@banners.test", "Str0ng@Pass");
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
