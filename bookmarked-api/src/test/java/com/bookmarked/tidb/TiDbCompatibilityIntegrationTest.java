package com.bookmarked.tidb;

import com.bookmarked.catalog.CategoryRepository;
import com.bookmarked.common.RateLimitService;
import com.bookmarked.mail.MailService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * The app on TiDB (the free TiDB Cloud deployment target): the TiDB migrations run,
 * LIKE search replaces MATCH ... AGAINST, and the paths that rely on row locks, atomic
 * stock updates and JSON queries work - checkout, stock adjustment and the audit log.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
@ActiveProfiles("tidb")
@TestPropertySource(properties = {
        "app.seed.demo-catalog=false",
        "app.seed.super-admin-email=admin@tidb.test",
        "app.seed.super-admin-password=Admin@12345",
        "app.seed.super-admin-phone=9000000014",
        "app.cookie.secure=false"
})
class TiDbCompatibilityIntegrationTest {

    @Container
    static GenericContainer<?> tidb = new GenericContainer<>(DockerImageName.parse("pingcap/tidb:v8.5.0"))
            .withExposedPorts(4000, 10080)
            .waitingFor(Wait.forHttp("/status").forPort(10080));

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) throws Exception {
        String base = "jdbc:mysql://" + tidb.getHost() + ":" + tidb.getMappedPort(4000);
        try (Connection c = DriverManager.getConnection(base + "/?useSSL=false", "root", "");
             Statement s = c.createStatement()) {
            // the collation TiDB Cloud users are told to create the database with
            s.execute("CREATE DATABASE IF NOT EXISTS bookmarked CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci");
        }
        registry.add("spring.datasource.url", () -> base + "/bookmarked?useSSL=false&serverTimezone=UTC");
        registry.add("spring.datasource.username", () -> "root");
        registry.add("spring.datasource.password", () -> "");
    }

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
    void the_store_works_on_tidb() throws Exception {
        assertThat(jdbc.queryForObject("select version()", String.class)).containsIgnoringCase("tidb");
        String admin = login("admin@tidb.test", "Admin@12345");

        // catalog: create a book, then find it by title, author and a word only in the description
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("format", "PAPERBACK");
        v.put("isbn", "9780306406157");
        v.put("mrp", "500");
        v.put("sellingPrice", "400");
        v.put("stock", 3);
        Map<String, Object> book = new LinkedHashMap<>();
        book.put("title", "The Tidal Library");
        book.put("description", "A story about a lighthouse keeper who catalogues driftwood.");
        book.put("authors", List.of("Mira Castellan"));
        book.put("categoryIds", List.of(categories.findBySlug("fiction").orElseThrow().getId()));
        book.put("variants", List.of(v));
        JsonNode created = json.readTree(mvc.perform(bearer(admin, post("/api/admin/books"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(book)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        long variant = created.get("variants").get(0).get("id").asLong();
        for (String q : new String[]{"tidal", "castellan", "driftwood", "9780306406157"}) {
            mvc.perform(get("/api/books").param("q", q)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.content[0].title").value("The Tidal Library"));
        }

        // stock adjustment: SELECT ... FOR UPDATE, atomic update, ledger and a JSON audit entry
        mvc.perform(bearer(admin, post("/api/admin/inventory/" + variant + "/adjust"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("reason", "RESTOCK", "quantity", 7))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.stock").value(10));
        assertThat(jdbc.queryForObject("""
                select count(*) from audit_logs where action = 'Inventory.adjust' and entity_id = ?
                """, Integer.class, String.valueOf(variant))).as("audit entry written").isEqualTo(1);
        assertThat(jdbc.queryForObject("""
                select json_unquote(json_extract(new_value, '$.stock')) from audit_logs
                where action = 'Inventory.adjust' and entity_id = ?
                """, String.class, String.valueOf(variant))).isEqualTo("10");

        // a customer buys two copies with Cash on Delivery
        String email = "reader@tidb.test";
        long userId = json.readTree(mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("fullName", "Tidal Reader", "email", email,
                                "phone", "9876500001", "password", "Str0ng@Pass"))))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("id").asLong();
        jdbc.update("update users set email_verified = true where id = ?", userId);
        String customer = login(email, "Str0ng@Pass");
        mvc.perform(bearer(customer, post("/api/cart/items")).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("variantId", variant, "quantity", 2)))).andExpect(status().isOk());
        Map<String, Object> address = new LinkedHashMap<>();
        address.put("fullName", "Tidal Reader");
        address.put("phone", "9876500001");
        address.put("line1", "1 Harbour Road");
        address.put("city", "Kochi");
        address.put("state", "Kerala");
        address.put("pincode", "682001");
        long addressId = json.readTree(mvc.perform(bearer(customer, post("/api/account/addresses"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(address)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("id").asLong();
        mvc.perform(bearer(customer, post("/api/checkout/create-order")).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("source", "CART", "paymentMethod", "COD", "addressId", addressId))))
                .andExpect(status().isCreated());
        assertThat(jdbc.queryForObject("select stock from book_variants where id = ?", Integer.class, variant)).isEqualTo(8);

        // the low-stock filter and the people admin queries
        mvc.perform(bearer(admin, get("/api/admin/inventory"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.rows.content[0].sold30").value(2));
        mvc.perform(bearer(admin, get("/api/admin/customers")).param("q", "tidal")).andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].orders").value(1));
        mvc.perform(bearer(admin, get("/api/admin/audit"))).andExpect(status().isOk());

        // My Library collection tables (V9, V10): the COD order already put the book on the shelves,
        // so adding it again returns the existing item; then track it and read the stats
        long bookId = created.get("id").asLong();
        String item = mvc.perform(bearer(customer, post("/api/library/items")).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("bookId", bookId, "ownership", "physical"))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.created").value(false))
                .andExpect(jsonPath("$.item.addedVia").value("PURCHASE"))
                .andExpect(jsonPath("$.item.newlyAdded").value(true))
                .andReturn().getResponse().getContentAsString();
        long itemId = json.readTree(item).get("item").get("id").asLong();
        mvc.perform(bearer(customer, org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .patch("/api/library/items/" + itemId)).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("progressPercent", 30))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("READING"));
        mvc.perform(bearer(customer, get("/api/library/items/stats")))
                .andExpect(jsonPath("$.reading").value(1)).andExpect(jsonPath("$.physical").value(1));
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
