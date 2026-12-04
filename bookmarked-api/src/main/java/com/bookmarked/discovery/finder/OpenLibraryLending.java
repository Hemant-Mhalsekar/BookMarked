package com.bookmarked.discovery.finder;

import com.bookmarked.discovery.DiscoveryProperties;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.JsonNode;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

/**
 * Open Library and the Internet Archive: public-domain scans anyone can read or download
 * ("public"), and books its library lends free to anyone with an account ("borrowable").
 */
@Component
public class OpenLibraryLending implements FinderSource {

    private final RestClient client;
    private final boolean enabled;
    private final Bucket throttle = Bucket.builder()
            .addLimit(Bandwidth.builder().capacity(2).refillGreedy(1, Duration.ofSeconds(1)).build())
            .build();

    @Autowired
    public OpenLibraryLending(DiscoveryProperties props, RestClient.Builder builder) {
        SimpleClientHttpRequestFactory timeouts = new SimpleClientHttpRequestFactory();
        timeouts.setConnectTimeout(Duration.ofSeconds(4));
        timeouts.setReadTimeout(Duration.ofSeconds(8));
        String base = props.openLibrary().baseUrl();
        this.client = builder.clone().requestFactory(timeouts)
                .baseUrl(base == null || base.isBlank() ? "https://openlibrary.org" : base)
                .defaultHeader("User-Agent", props.userAgent()).build();
        this.enabled = props.openLibrary().enabled();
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
    public List<FinderOption> find(String title, String author) {
        if (!throttle.tryConsume(1)) {
            throw new Unavailable("Open Library is busy; try again in a moment.", null);
        }
        JsonNode body;
        try {
            body = client.get().uri(u -> {
                u.path("/search.json").queryParam("title", title).queryParam("limit", 10)
                        .queryParam("fields", "key,title,author_name,first_publish_year,ebook_access,ia");
                if (author != null && !author.isBlank()) {
                    u.queryParam("author", author);
                }
                return u.build();
            }).retrieve().body(JsonNode.class);
        } catch (RestClientException e) {
            throw new Unavailable("Open Library didn't answer.", e);
        }
        return parse(body, title, author);
    }

    static List<FinderOption> parse(JsonNode body, String title, String author) {
        List<FinderOption> out = new ArrayList<>();
        if (body == null) {
            return out;
        }
        boolean scan = false;
        boolean loan = false;
        for (JsonNode doc : body.path("docs")) {
            String found = doc.path("title").asString("");
            List<String> authors = new ArrayList<>();
            doc.path("author_name").forEach(a -> authors.add(a.asString("")));
            if (!FinderMatch.sameTitle(title, found) || !FinderMatch.sameAuthor(author, authors)) {
                continue;
            }
            String access = doc.path("ebook_access").asString("");
            String ia = doc.path("ia").path(0).asString(null);
            String key = doc.path("key").asString("");
            if (!scan && "public".equals(access) && ia != null && ia.matches("[A-Za-z0-9._-]{1,100}")) {
                out.add(new FinderOption(FinderOption.FREE, "Internet Archive", found, String.join(", ", authors),
                        "https://archive.org/details/" + ia, null, "Scan", null, null,
                        "A scan of a public-domain print edition: read online or download"));
                scan = true;
            } else if (!loan && "borrowable".equals(access) && key.matches("/works/OL\\d{1,12}W")) {
                out.add(new FinderOption(FinderOption.BORROW, "Open Library", found, String.join(", ", authors),
                        "https://openlibrary.org" + key, null, "Loan", null, null,
                        "Borrow it free for two weeks with an Open Library account"));
                loan = true;
            }
        }
        return out;
    }
}
