package com.bookmarked.banner;

import com.bookmarked.common.ApiException;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Home page hero banners (BANNER_MANAGE): an image, an optional headline and link,
 * an optional schedule, and a display order. The store shows the active ones whose
 * schedule includes "now", lowest order first.
 * <p>
 * Images are addressed by an https URL (a CDN or the publisher's site). Links are
 * either a path on this site ("/books?category=fiction") or an https URL, never a
 * javascript: or protocol-relative URL.
 */
@Service
public class BannerService {

    public static final int MAX_LIVE = 6;
    private static final Pattern HTTPS = Pattern.compile("^https://[^\\s\"'<>]+$");
    private static final Pattern SITE_PATH = Pattern.compile("^/(?!/)[^\\s\"'<>]*$");

    public record BannerRequest(
            @NotBlank(message = "Enter the image address") @Size(max = 500) String imageUrl,
            @Size(max = 120, message = "Keep the headline under 120 characters") String title,
            @Size(max = 500) String link,
            Instant startsAt,
            Instant endsAt,
            @Min(0) @Max(999) int displayOrder,
            boolean active) {
    }

    public record Banner(Long id, String imageUrl, String title, String link, Instant startsAt, Instant endsAt,
                         int displayOrder, boolean active, boolean live) {
    }

    /** What the store shows. */
    public record PublicBanner(Long id, String imageUrl, String title, String link) {
    }

    /** Published so the home page cache can drop its copy. */
    public record BannersChanged() {
    }

    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final ApplicationEventPublisher events;

    public BannerService(JdbcTemplate jdbc, Clock clock, ApplicationEventPublisher events) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public List<PublicBanner> live() {
        Timestamp now = Timestamp.from(clock.instant());
        return jdbc.query("""
                select id, image_url, title, link from banners
                where active = true and (starts_at is null or starts_at <= ?) and (ends_at is null or ends_at > ?)
                order by display_order, id limit ?
                """, (rs, i) -> new PublicBanner(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4)),
                now, now, MAX_LIVE);
    }

    @Transactional(readOnly = true)
    public List<Banner> all() {
        return jdbc.query("select id, image_url, title, link, starts_at, ends_at, display_order, active from banners "
                + "order by display_order, id", mapper());
    }

    @Transactional
    public Banner create(BannerRequest req) {
        Clean c = clean(req);
        GeneratedKeyHolder key = new GeneratedKeyHolder();
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement("""
                    insert into banners (image_url, title, link, starts_at, ends_at, display_order, active)
                    values (?, ?, ?, ?, ?, ?, ?)
                    """, Statement.RETURN_GENERATED_KEYS);
            ps.setString(1, c.imageUrl());
            ps.setString(2, c.title());
            ps.setString(3, c.link());
            ps.setTimestamp(4, ts(req.startsAt()));
            ps.setTimestamp(5, ts(req.endsAt()));
            ps.setInt(6, req.displayOrder());
            ps.setBoolean(7, req.active());
            return ps;
        }, key);
        events.publishEvent(new BannersChanged());
        return get(key.getKey().longValue());
    }

    @Transactional
    public Banner update(long id, BannerRequest req) {
        get(id);
        Clean c = clean(req);
        jdbc.update("""
                update banners set image_url = ?, title = ?, link = ?, starts_at = ?, ends_at = ?, display_order = ?, active = ?
                where id = ?
                """, c.imageUrl(), c.title(), c.link(), ts(req.startsAt()), ts(req.endsAt()), req.displayOrder(),
                req.active(), id);
        events.publishEvent(new BannersChanged());
        return get(id);
    }

    @Transactional
    public void delete(long id) {
        get(id);
        jdbc.update("delete from banners where id = ?", id);
        events.publishEvent(new BannersChanged());
    }

    // ------------------------------------------------------------------

    private record Clean(String imageUrl, String title, String link) {
    }

    private static Clean clean(BannerRequest req) {
        String image = req.imageUrl().strip();
        if (!HTTPS.matcher(image).matches()) {
            throw ApiException.badRequest("INVALID_IMAGE_URL", "The image address must start with https://");
        }
        String link = req.link() == null || req.link().isBlank() ? null : req.link().strip();
        if (link != null && !SITE_PATH.matcher(link).matches() && !HTTPS.matcher(link).matches()) {
            throw ApiException.badRequest("INVALID_LINK", "Link to a page on this site (starting with /) or an https:// address.");
        }
        if (req.startsAt() != null && req.endsAt() != null && !req.endsAt().isAfter(req.startsAt())) {
            throw ApiException.badRequest("INVALID_SCHEDULE", "The end must be after the start.");
        }
        String title = req.title() == null || req.title().isBlank() ? null : req.title().strip();
        return new Clean(image, title, link);
    }

    private Banner get(long id) {
        List<Banner> rows = jdbc.query("select id, image_url, title, link, starts_at, ends_at, display_order, active "
                + "from banners where id = ?", mapper(), id);
        if (rows.isEmpty()) {
            throw ApiException.notFound("BANNER_NOT_FOUND", "Banner not found.");
        }
        return rows.get(0);
    }

    private RowMapper<Banner> mapper() {
        Instant now = clock.instant();
        return (rs, i) -> {
            Instant start = rs.getTimestamp(5) == null ? null : rs.getTimestamp(5).toInstant();
            Instant end = rs.getTimestamp(6) == null ? null : rs.getTimestamp(6).toInstant();
            boolean active = rs.getBoolean(8);
            boolean live = active && (start == null || !start.isAfter(now)) && (end == null || end.isAfter(now));
            return new Banner(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), start, end,
                    rs.getInt(7), active, live);
        };
    }

    private static Timestamp ts(Instant i) {
        return i == null ? null : Timestamp.from(i);
    }
}
