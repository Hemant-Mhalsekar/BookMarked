package com.bookmarked.discovery.finder;

import com.bookmarked.discovery.DiscoveryProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.JsonNode;

import java.time.Duration;
import java.time.Year;
import java.util.ArrayList;
import java.util.List;

/**
 * Free e-books from Project Gutenberg, found through Gutendex (an open JSON index of
 * Gutenberg's catalogue). Gutenberg's books are public domain in the US; the note says
 * whether that also holds in India (author dead for more than 60 years).
 */
@Component
public class GutenbergSource implements FinderSource {

    private final RestClient client;
    private final boolean enabled;

    @Autowired
    public GutenbergSource(DiscoveryProperties props, RestClient.Builder builder,
                           @Value("${app.discovery.gutendex.base-url:https://gutendex.com}") String baseUrl,
                           @Value("${app.discovery.gutendex.enabled:true}") boolean enabled) {
        SimpleClientHttpRequestFactory timeouts = new SimpleClientHttpRequestFactory();
        timeouts.setConnectTimeout(Duration.ofSeconds(4));
        timeouts.setReadTimeout(Duration.ofSeconds(10));
        this.client = builder.clone().requestFactory(timeouts).baseUrl(baseUrl)
                .defaultHeader("User-Agent", props.userAgent()).build();
        this.enabled = enabled;
    }

    @Override
    public String label() {
        return "Project Gutenberg";
    }

    @Override
    public boolean enabled() {
        return enabled;
    }

    @Override
    public List<FinderOption> find(String title, String author) {
        String q = (title + " " + (author == null ? "" : author)).strip();
        JsonNode body;
        try {
            body = client.get().uri(u -> u.path("/books/").queryParam("search", q).build()).retrieve().body(JsonNode.class);
        } catch (RestClientException e) {
            throw new Unavailable("Project Gutenberg didn't answer.", e);
        }
        return parse(body, title, author, Year.now().getValue());
    }

    static List<FinderOption> parse(JsonNode body, String title, String author, int thisYear) {
        List<FinderOption> out = new ArrayList<>();
        if (body == null) {
            return out;
        }
        for (JsonNode book : body.path("results")) {
            if (book.path("copyright").asBoolean(false)) {
                continue;   // still in copyright somewhere: Gutenberg flags these
            }
            List<String> authors = new ArrayList<>();
            Integer died = null;
            for (JsonNode a : book.path("authors")) {
                authors.add(displayName(a.path("name").asString("")));
                if (a.hasNonNull("death_year")) {
                    died = died == null ? a.get("death_year").asInt() : Math.max(died, a.get("death_year").asInt());
                }
            }
            String found = book.path("title").asString("");
            if (!FinderMatch.sameTitle(title, found) || !FinderMatch.sameAuthor(author, authors)) {
                continue;
            }
            long id = book.path("id").asLong(0);
            if (id <= 0) {
                continue;
            }
            JsonNode formats = book.path("formats");
            String epub = formats.path("application/epub+zip").asString(null);
            String note = died != null && thisYear > died + 60
                    ? "Public domain in India too (author died in " + died + ")"
                    : "Public domain in the US; check the rules where you live";
            out.add(new FinderOption(FinderOption.FREE, "Project Gutenberg", found, String.join(", ", authors),
                    "https://www.gutenberg.org/ebooks/" + id, https(epub), epub != null ? "EPUB" : "Online", null, null, note));
            if (out.size() == 2) {
                break;   // the most downloaded editions come first
            }
        }
        return out;
    }

    /** Gutenberg writes "Carroll, Lewis". */
    private static String displayName(String name) {
        int comma = name.indexOf(", ");
        if (comma > 0 && name.indexOf(", ", comma + 1) < 0) {
            return name.substring(comma + 2) + " " + name.substring(0, comma);
        }
        return name;
    }

    private static String https(String url) {
        return url != null && url.startsWith("https://") ? url : url != null && url.startsWith("http://") ? "https://" + url.substring(7) : null;
    }
}
