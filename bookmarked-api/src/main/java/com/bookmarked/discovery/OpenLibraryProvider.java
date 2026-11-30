package com.bookmarked.discovery;

import com.fasterxml.jackson.databind.JsonNode;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriBuilder;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.function.Function;
import java.util.regex.Pattern;

/**
 * Open Library (openlibrary.org), the default metadata source: free, no key.
 * Following its API guidelines: one search.json call per lookup (never per-book
 * crawling), an identifying User-Agent, at most 3 requests a second from this
 * instance, results cached by {@link DiscoveryService}, and covers linked by cover
 * id from covers.openlibrary.org (id lookups aren't rate limited).
 */
@Component
public class OpenLibraryProvider implements BookMetadataProvider {

    static final String FIELDS = "key,title,subtitle,author_name,first_publish_year,cover_i,number_of_pages_median,"
            + "editions,editions.key,editions.title,editions.isbn,editions.publisher,editions.publish_date,"
            + "editions.cover_i,editions.language";
    private static final Pattern WORK_ID = Pattern.compile("^OL\\d{1,12}W$");

    private final RestClient client;
    private final boolean enabled;
    private final Bucket throttle = Bucket.builder()
            .addLimit(Bandwidth.builder().capacity(3).refillGreedy(3, Duration.ofSeconds(1)).build())
            .build();

    @Autowired
    public OpenLibraryProvider(DiscoveryProperties props, RestClient.Builder builder) {
        this(props.openLibrary().enabled(), client(props, builder.clone().requestFactory(timeouts())));
    }

    /** Tests build the client from a builder bound to a mock server. */
    OpenLibraryProvider(boolean enabled, RestClient client) {
        this.enabled = enabled;
        this.client = client;
    }

    static RestClient client(DiscoveryProperties props, RestClient.Builder builder) {
        String base = props.openLibrary().baseUrl();
        return builder
                .baseUrl(base == null || base.isBlank() ? "https://openlibrary.org" : base)
                .defaultHeader("User-Agent", props.userAgent())
                .build();
    }

    private static SimpleClientHttpRequestFactory timeouts() {
        SimpleClientHttpRequestFactory timeouts = new SimpleClientHttpRequestFactory();
        timeouts.setConnectTimeout(Duration.ofSeconds(4));
        timeouts.setReadTimeout(Duration.ofSeconds(8));
        return timeouts;
    }

    @Override
    public String id() {
        return "OPEN_LIBRARY";
    }

    @Override
    public String label() {
        return "Open Library";
    }

    @Override
    public boolean enabled() {
        return enabled;
    }

    @Override
    public List<ExternalBook> search(String query, Field field, int limit) {
        String param = switch (field) {
            case TITLE -> "title";
            case AUTHOR -> "author";
            case ISBN -> "isbn";
            case PUBLISHER -> "publisher";
            case ANY -> "q";
        };
        return docs(u -> u.queryParam(param, query).queryParam("limit", limit));
    }

    @Override
    public Optional<ExternalBook> byIsbn(String isbn13) {
        return docs(u -> u.queryParam("isbn", isbn13).queryParam("limit", 1)).stream().findFirst();
    }

    @Override
    public Optional<ExternalBook> byRef(String ref) {
        if (ref == null || !WORK_ID.matcher(ref).matches()) {
            return Optional.empty();
        }
        return docs(u -> u.queryParam("q", "key:/works/" + ref).queryParam("limit", 1)).stream().findFirst();
    }

    private List<ExternalBook> docs(Function<UriBuilder, UriBuilder> query) {
        if (!throttle.tryConsume(1)) {
            throw new ProviderUnavailableException("Open Library is busy; try again in a moment.", null);
        }
        JsonNode body;
        try {
            body = client.get()
                    .uri(u -> query.apply(u.path("/search.json")).queryParam("fields", FIELDS).build())
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientException e) {
            throw new ProviderUnavailableException("Open Library didn't answer.", e);
        }
        List<ExternalBook> books = new ArrayList<>();
        if (body == null) {
            return books;
        }
        for (JsonNode doc : body.path("docs")) {
            ExternalBook b = parse(doc);
            if (b != null) {
                books.add(b);
            }
        }
        return books;
    }

    static ExternalBook parse(JsonNode doc) {
        String key = doc.path("key").asText("");           // "/works/OL45804W"
        String ref = key.startsWith("/works/") ? key.substring(7) : null;
        String title = text(doc, "title");
        if (ref == null || !WORK_ID.matcher(ref).matches() || title == null) {
            return null;
        }
        List<String> authors = new ArrayList<>();
        doc.path("author_name").forEach(a -> authors.add(a.asText()));
        JsonNode edition = doc.path("editions").path("docs").path(0);

        String isbn13 = null;
        String isbn10 = null;
        for (JsonNode i : edition.path("isbn")) {
            Optional<String> valid = com.bookmarked.catalog.CatalogText.normalizeIsbn(i.asText());
            if (valid.isEmpty()) {
                continue;
            }
            if (valid.get().length() == 13 && isbn13 == null) {
                isbn13 = valid.get();
            } else if (valid.get().length() == 10 && isbn10 == null) {
                isbn10 = valid.get();
            }
        }
        if (isbn13 == null && isbn10 != null) {
            isbn13 = Isbns.from10(isbn10);
        }
        if (isbn10 == null && isbn13 != null) {
            isbn10 = Isbns.toIsbn10(isbn13).orElse(null);
        }
        long coverId = edition.path("cover_i").asLong(doc.path("cover_i").asLong(0));
        String language = edition.path("language").path(0).asText(null);
        return new ExternalBook("OPEN_LIBRARY", ref,
                firstNonNull(text(edition, "title"), title),
                text(doc, "subtitle"),
                List.copyOf(authors),
                edition.path("publisher").path(0).asText(null),
                text(edition, "publish_date"),
                doc.hasNonNull("first_publish_year") ? doc.get("first_publish_year").asInt() : null,
                doc.hasNonNull("number_of_pages_median") ? doc.get("number_of_pages_median").asInt() : null,
                language,
                isbn13, isbn10,
                coverId > 0 ? "https://covers.openlibrary.org/b/id/" + coverId + "-M.jpg" : null,
                null,
                "https://openlibrary.org/works/" + ref);
    }

    private static String text(JsonNode node, String field) {
        JsonNode v = node.path(field);
        return v.isTextual() && !v.asText().isBlank() ? v.asText().strip() : null;
    }

    private static String firstNonNull(String a, String b) {
        return a != null ? a : b;
    }
}
