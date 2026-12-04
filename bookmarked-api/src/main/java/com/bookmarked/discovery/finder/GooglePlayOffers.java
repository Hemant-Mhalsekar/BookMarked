package com.bookmarked.discovery.finder;

import com.bookmarked.discovery.DiscoveryProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.JsonNode;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

/**
 * Google Play Books, through the official Google Books API (only with GOOGLE_BOOKS_API_KEY):
 * free public-domain e-books, and the price of e-books on sale in India.
 */
@Component
public class GooglePlayOffers implements FinderSource {

    private final RestClient client;
    private final String apiKey;

    @Autowired
    public GooglePlayOffers(DiscoveryProperties props, RestClient.Builder builder) {
        SimpleClientHttpRequestFactory timeouts = new SimpleClientHttpRequestFactory();
        timeouts.setConnectTimeout(Duration.ofSeconds(4));
        timeouts.setReadTimeout(Duration.ofSeconds(8));
        String base = props.googleBooks().baseUrl();
        this.client = builder.clone().requestFactory(timeouts)
                .baseUrl(base == null || base.isBlank() ? "https://www.googleapis.com" : base).build();
        this.apiKey = props.googleBooks().apiKey();
    }

    @Override
    public String label() {
        return "Google Play Books";
    }

    @Override
    public boolean enabled() {
        return apiKey != null && !apiKey.isBlank();
    }

    @Override
    public List<FinderOption> find(String title, String author) {
        String q = "intitle:\"" + title.replace("\"", "") + "\""
                + (author == null || author.isBlank() ? "" : " inauthor:\"" + author.replace("\"", "") + "\"");
        JsonNode body;
        try {
            body = client.get().uri(u -> u.path("/books/v1/volumes").queryParam("q", q).queryParam("country", "IN")
                    .queryParam("filter", "ebooks").queryParam("maxResults", 10).queryParam("key", apiKey).build())
                    .retrieve().body(JsonNode.class);
        } catch (RestClientException e) {
            throw new Unavailable("Google Books didn't answer.", e);
        }
        return parse(body, title, author);
    }

    static List<FinderOption> parse(JsonNode body, String title, String author) {
        List<FinderOption> out = new ArrayList<>();
        if (body == null) {
            return out;
        }
        boolean free = false;
        boolean sale = false;
        for (JsonNode item : body.path("items")) {
            JsonNode info = item.path("volumeInfo");
            List<String> authors = new ArrayList<>();
            info.path("authors").forEach(a -> authors.add(a.asString("")));
            String found = info.path("title").asString("");
            if (!FinderMatch.sameTitle(title, found) || !FinderMatch.sameAuthor(author, authors)) {
                continue;
            }
            JsonNode saleInfo = item.path("saleInfo");
            String saleability = saleInfo.path("saleability").asString("");
            String link = https(saleInfo.path("buyLink").asString(null));
            String reader = https(item.path("accessInfo").path("webReaderLink").asString(null));
            if (!free && "FREE".equals(saleability)) {
                out.add(new FinderOption(FinderOption.FREE, "Google Play Books", found, String.join(", ", authors),
                        link != null ? link : reader, null, "E-book", null, null, "Free on Google Play Books"));
                free = true;
            } else if (!sale && "FOR_SALE".equals(saleability) && saleInfo.path("retailPrice").has("amount") && link != null) {
                JsonNode price = saleInfo.path("retailPrice");
                out.add(new FinderOption(FinderOption.BUY, "Google Play Books", found, String.join(", ", authors),
                        link, null, "E-book", new BigDecimal(price.path("amount").asString("0")),
                        price.path("currencyCode").asString("INR"), "E-book price on Google Play"));
                sale = true;
            }
        }
        return out;
    }

    private static String https(String url) {
        return url == null ? null : url.startsWith("https://") ? url : url.startsWith("http://") ? "https://" + url.substring(7) : null;
    }
}
