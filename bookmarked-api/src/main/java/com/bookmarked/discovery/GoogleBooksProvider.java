package com.bookmarked.discovery;

import com.bookmarked.catalog.CatalogText;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Google Books, used only when GOOGLE_BOOKS_API_KEY is set (its public data needs a
 * key) and only as a fallback when Open Library finds nothing. Its results are shown
 * as returned, with "Powered by Google" beside them and a link to each book on
 * Google Books, as its branding guidelines require.
 */
@Component
public class GoogleBooksProvider implements BookMetadataProvider {

    private static final Pattern VOLUME_ID = Pattern.compile("^[A-Za-z0-9_-]{6,24}$");

    private final RestClient client;
    private final String apiKey;

    @Autowired
    public GoogleBooksProvider(DiscoveryProperties props, RestClient.Builder builder) {
        this(props.googleBooks().apiKey(), client(props, builder.clone().requestFactory(timeouts())));
    }

    /** Tests build the client from a builder bound to a mock server. */
    GoogleBooksProvider(String apiKey, RestClient client) {
        this.apiKey = apiKey;
        this.client = client;
    }

    static RestClient client(DiscoveryProperties props, RestClient.Builder builder) {
        String base = props.googleBooks().baseUrl();
        return builder.baseUrl(base == null || base.isBlank() ? "https://www.googleapis.com" : base).build();
    }

    private static SimpleClientHttpRequestFactory timeouts() {
        SimpleClientHttpRequestFactory timeouts = new SimpleClientHttpRequestFactory();
        timeouts.setConnectTimeout(Duration.ofSeconds(4));
        timeouts.setReadTimeout(Duration.ofSeconds(8));
        return timeouts;
    }

    @Override
    public String id() {
        return "GOOGLE_BOOKS";
    }

    @Override
    public String label() {
        return "Google Books";
    }

    @Override
    public boolean enabled() {
        return apiKey != null && !apiKey.isBlank();
    }

    @Override
    public List<ExternalBook> search(String query, Field field, int limit) {
        String q = switch (field) {
            case TITLE -> "intitle:" + query;
            case AUTHOR -> "inauthor:" + query;
            case ISBN -> "isbn:" + query;
            case PUBLISHER -> "inpublisher:" + query;
            case ANY -> query;
        };
        return volumes(q, Math.min(limit, 40));
    }

    @Override
    public Optional<ExternalBook> byIsbn(String isbn13) {
        return volumes("isbn:" + isbn13, 1).stream().findFirst();
    }

    @Override
    public Optional<ExternalBook> byRef(String ref) {
        if (!enabled() || ref == null || !VOLUME_ID.matcher(ref).matches()) {
            return Optional.empty();
        }
        try {
            JsonNode v = client.get().uri(u -> u.path("/books/v1/volumes/{id}").queryParam("key", apiKey).build(ref))
                    .retrieve().body(JsonNode.class);
            return Optional.ofNullable(v == null ? null : parse(v));
        } catch (HttpClientErrorException.NotFound e) {
            return Optional.empty();
        } catch (RestClientException e) {
            throw new ProviderUnavailableException("Google Books didn't answer.", e);
        }
    }

    private List<ExternalBook> volumes(String q, int limit) {
        if (!enabled()) {
            return List.of();
        }
        JsonNode body;
        try {
            body = client.get().uri(u -> u.path("/books/v1/volumes")
                            .queryParam("q", q)
                            .queryParam("maxResults", limit)
                            .queryParam("printType", "books")
                            .queryParam("key", apiKey)
                            .build())
                    .retrieve().body(JsonNode.class);
        } catch (RestClientException e) {
            throw new ProviderUnavailableException("Google Books didn't answer.", e);
        }
        List<ExternalBook> books = new ArrayList<>();
        if (body != null) {
            for (JsonNode item : body.path("items")) {
                ExternalBook b = parse(item);
                if (b != null) {
                    books.add(b);
                }
            }
        }
        return books;
    }

    static ExternalBook parse(JsonNode item) {
        String id = item.path("id").asText(null);
        JsonNode info = item.path("volumeInfo");
        String title = info.path("title").asText(null);
        if (id == null || !VOLUME_ID.matcher(id).matches() || title == null || title.isBlank()) {
            return null;
        }
        String isbn13 = null;
        String isbn10 = null;
        for (JsonNode ident : info.path("industryIdentifiers")) {
            String type = ident.path("type").asText("");
            Optional<String> valid = CatalogText.normalizeIsbn(ident.path("identifier").asText(null));
            if ("ISBN_13".equals(type) && valid.filter(v -> v.length() == 13).isPresent()) {
                isbn13 = valid.get();
            } else if ("ISBN_10".equals(type) && valid.filter(v -> v.length() == 10).isPresent()) {
                isbn10 = valid.get();
            }
        }
        if (isbn13 == null && isbn10 != null) {
            isbn13 = Isbns.from10(isbn10);
        }
        List<String> authors = new ArrayList<>();
        info.path("authors").forEach(a -> authors.add(a.asText()));
        String cover = info.path("imageLinks").path("thumbnail").asText(null);
        if (cover != null) {
            cover = cover.replaceFirst("^http://", "https://");
        }
        String date = info.path("publishedDate").asText(null);
        Integer year = date != null && date.matches("^\\d{4}.*") ? Integer.valueOf(date.substring(0, 4)) : null;
        return new ExternalBook("GOOGLE_BOOKS", id, title.strip(), info.path("subtitle").asText(null), List.copyOf(authors),
                info.path("publisher").asText(null), date, year,
                info.hasNonNull("pageCount") ? info.get("pageCount").asInt() : null,
                info.path("language").asText(null), isbn13, isbn10,
                cover != null && cover.startsWith("https://") ? cover : null,
                info.path("description").asText(null),
                info.path("canonicalVolumeLink").asText(info.path("infoLink").asText(null)));
    }
}
