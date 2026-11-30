package com.bookmarked.library;

import com.bookmarked.common.ApiException;
import com.bookmarked.order.InvoiceService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import javax.imageio.ImageIO;
import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Enumeration;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipException;
import java.util.zip.ZipFile;
import java.util.zip.ZipOutputStream;

/**
 * CBZ comics: a zip of page images, read in file-name order (page2 before page10).
 *
 * Uploads are checked defensively, because a zip can lie: the bytes are counted as they
 * are read (declared sizes aren't trusted, so a "zip bomb" is stopped), entry names may
 * not climb out of the archive, every page must really be a JPEG, PNG, WebP or GIF (by its
 * first bytes, not its name), and there are caps on pages and on the unpacked size.
 * ComicInfo.xml, macOS "__MACOSX" folders and hidden files are allowed and ignored.
 */
@Component
public class CbzTools {

    private static final Logger log = LoggerFactory.getLogger(CbzTools.class);

    public static final int MAX_PAGES = 2000;
    static final int MAX_ENTRIES = 5000;
    static final long MAX_PAGE_BYTES = 40L * 1024 * 1024;
    static final long MAX_UNPACKED_BYTES = 600L * 1024 * 1024;

    private static final byte[] ZIP_MAGIC = {'P', 'K', 3, 4};
    private static final Set<String> IMAGE_EXTENSIONS = Set.of("jpg", "jpeg", "png", "webp", "gif");
    private static final Set<String> IGNORED_EXTENSIONS = Set.of("xml", "txt", "nfo", "sfv", "db", "ini", "url", "md");

    public record Inspection(int pages) {
    }

    /** True when the file begins with a zip local-file header. */
    public static boolean looksLikeZip(Path file) throws IOException {
        try (InputStream in = Files.newInputStream(file)) {
            return Arrays.equals(in.readNBytes(ZIP_MAGIC.length), ZIP_MAGIC);
        }
    }

    /** Opens the archive and reads every page: rejects anything that isn't a safe comic. */
    public Inspection inspect(Path file) {
        return new Inspection(pageNames(file).size());
    }

    /** The page entries, in reading order (natural sort of their names). */
    List<String> pageNames(Path file) {
        try (ZipFile zip = new ZipFile(file.toFile(), StandardCharsets.UTF_8)) {
            List<String> pages = new ArrayList<>();
            long unpacked = 0;
            int entries = 0;
            Enumeration<? extends ZipEntry> all = zip.entries();
            while (all.hasMoreElements()) {
                ZipEntry e = all.nextElement();
                if (++entries > MAX_ENTRIES) {
                    throw bad("CBZ_TOO_MANY_FILES", "That comic has too many files in it.");
                }
                String name = e.getName();
                if (unsafe(name)) {
                    throw bad("CBZ_UNSAFE", "That comic has files with unsafe names.");
                }
                if (e.isDirectory() || ignored(name)) {
                    continue;
                }
                if (!IMAGE_EXTENSIONS.contains(extension(name))) {
                    throw bad("CBZ_NOT_IMAGES", "A CBZ may only contain page images (JPEG, PNG, WebP or GIF). Found: " + shortName(name));
                }
                long size;
                byte[] head;
                try (InputStream in = zip.getInputStream(e)) {
                    head = in.readNBytes(12);
                    size = head.length + countRest(in, MAX_PAGE_BYTES - head.length);
                }
                if (!isImage(head)) {
                    throw bad("CBZ_NOT_IMAGES", "Page " + shortName(name) + " isn't really an image.");
                }
                unpacked += size;
                if (unpacked > MAX_UNPACKED_BYTES) {
                    throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "CBZ_TOO_LARGE",
                            "That comic unpacks to more than 600 MB. Use smaller page images.");
                }
                pages.add(name);
                if (pages.size() > MAX_PAGES) {
                    throw bad("CBZ_TOO_MANY_PAGES", "Comics can have up to " + MAX_PAGES + " pages.");
                }
            }
            if (pages.isEmpty()) {
                throw bad("CBZ_EMPTY", "That CBZ has no page images.");
            }
            pages.sort(NATURAL);
            return pages;
        } catch (ZipException | IllegalArgumentException e) {
            // IllegalArgumentException: file names that aren't valid UTF-8
            throw bad("CBZ_UNREADABLE", "That CBZ couldn't be read. Is it damaged or password-protected?");
        } catch (IOException e) {
            throw bad("CBZ_UNREADABLE", "That CBZ couldn't be read. Is it damaged or password-protected?");
        }
    }

    /** The first {@code pages} pages as a new CBZ (the free sample). */
    public byte[] firstPages(Path file, int pages) throws IOException {
        List<String> names = pageNames(file);
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ZipFile zip = new ZipFile(file.toFile(), StandardCharsets.UTF_8); ZipOutputStream out = new ZipOutputStream(bytes)) {
            int n = Math.min(pages, names.size());
            for (int i = 0; i < n; i++) {
                String name = names.get(i);
                out.putNextEntry(new ZipEntry(String.format(Locale.ROOT, "%04d.%s", i + 1, extension(name))));
                try (InputStream in = zip.getInputStream(zip.getEntry(name))) {
                    in.transferTo(out);
                }
                out.closeEntry();
            }
        }
        return bytes.toByteArray();
    }

    /**
     * Writes the buyer's copy: a licence page first (the buyer's name and email drawn on an
     * image), then the pages renamed in order, plus ComicInfo.xml and the zip comment naming
     * the buyer, so a shared copy can be traced back.
     */
    public void watermark(InputStream source, String buyerName, String buyerEmail, String orderRef, OutputStream target)
            throws IOException {
        String licence = InvoiceService.clean("Licensed to " + buyerName + " <" + buyerEmail + ">"
                + (orderRef == null ? "" : " - order " + orderRef) + " - BookMarked. Please don't share.");
        Path temp = Files.createTempFile("bm-cbz-", ".cbz");
        try {
            Files.copy(source, temp, java.nio.file.StandardCopyOption.REPLACE_EXISTING);
            List<String> names = pageNames(temp);
            ZipOutputStream out = new ZipOutputStream(target);
            out.setComment(licence);
            byte[] page = licencePage(buyerName, buyerEmail, orderRef);
            if (page != null) {
                out.putNextEntry(new ZipEntry("0000.png"));
                out.write(page);
                out.closeEntry();
            }
            try (ZipFile zip = new ZipFile(temp.toFile(), StandardCharsets.UTF_8)) {
                for (int i = 0; i < names.size(); i++) {
                    String name = names.get(i);
                    out.putNextEntry(new ZipEntry(String.format(Locale.ROOT, "%04d.%s", i + 1, extension(name))));
                    try (InputStream in = zip.getInputStream(zip.getEntry(name))) {
                        in.transferTo(out);
                    }
                    out.closeEntry();
                }
            }
            out.putNextEntry(new ZipEntry("ComicInfo.xml"));
            out.write(("<?xml version=\"1.0\" encoding=\"utf-8\"?>\n<ComicInfo><Notes>" + xml(licence)
                    + "</Notes></ComicInfo>\n").getBytes(StandardCharsets.UTF_8));
            out.closeEntry();
            out.finish();
        } finally {
            Files.deleteIfExists(temp);
        }
    }

    /** A plain licence page as a PNG, or null if this server can't draw text (no fonts installed). */
    static byte[] licencePage(String buyerName, String buyerEmail, String orderRef) {
        try {
            int w = 1200;
            int h = 1700;
            BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
            Graphics2D g = img.createGraphics();
            g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g.setColor(new Color(0xF5EEE1));
            g.fillRect(0, 0, w, h);
            g.setColor(new Color(0x2A2119));
            g.setStroke(new BasicStroke(4));
            g.drawRect(60, 60, w - 120, h - 120);
            g.setFont(new Font(Font.SERIF, Font.BOLD, 72));
            centre(g, "BookMarked.", w, 520);
            g.setFont(new Font(Font.SANS_SERIF, Font.PLAIN, 40));
            centre(g, "This copy is licensed to", w, 760);
            g.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 52));
            centre(g, InvoiceService.clean(buyerName), w, 860);
            g.setFont(new Font(Font.SANS_SERIF, Font.PLAIN, 40));
            centre(g, InvoiceService.clean(buyerEmail), w, 940);
            if (orderRef != null) {
                centre(g, "Order " + InvoiceService.clean(orderRef), w, 1010);
            }
            g.setFont(new Font(Font.SANS_SERIF, Font.ITALIC, 34));
            centre(g, "For your own reading. Please don't share it.", w, 1240);
            g.dispose();
            ByteArrayOutputStream png = new ByteArrayOutputStream();
            ImageIO.write(img, "png", png);
            return png.toByteArray();
        } catch (Throwable noFonts) {
            // a server without fonts can't draw text; ComicInfo.xml and the zip comment still carry the licence
            log.warn("Couldn't draw the CBZ licence page: {}", noFonts.toString());
            return null;
        }
    }

    private static void centre(Graphics2D g, String text, int width, int baseline) {
        String s = text.length() > 60 ? text.substring(0, 57) + "..." : text;
        int x = Math.max(80, (width - g.getFontMetrics().stringWidth(s)) / 2);
        g.drawString(s, x, baseline);
    }

    // ------------------------------------------------------------------

    /** Reads to the end, returning how many bytes there were; stops (and refuses) past the limit. */
    private static long countRest(InputStream in, long limit) throws IOException {
        byte[] buf = new byte[64 * 1024];
        long total = 0;
        int n;
        while ((n = in.read(buf)) > 0) {
            total += n;
            if (total > limit) {
                throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "CBZ_PAGE_TOO_LARGE",
                        "One of the pages is bigger than 40 MB. Use smaller page images.");
            }
        }
        return total;
    }

    static boolean isImage(byte[] h) {
        if (h.length >= 3 && (h[0] & 0xFF) == 0xFF && (h[1] & 0xFF) == 0xD8 && (h[2] & 0xFF) == 0xFF) {
            return true; // JPEG
        }
        if (h.length >= 8 && (h[0] & 0xFF) == 0x89 && h[1] == 'P' && h[2] == 'N' && h[3] == 'G') {
            return true; // PNG
        }
        if (h.length >= 6 && h[0] == 'G' && h[1] == 'I' && h[2] == 'F' && h[3] == '8') {
            return true; // GIF
        }
        return h.length >= 12 && h[0] == 'R' && h[1] == 'I' && h[2] == 'F' && h[3] == 'F'
                && h[8] == 'W' && h[9] == 'E' && h[10] == 'B' && h[11] == 'P'; // WebP
    }

    /** Absolute paths, drive letters or ".." segments: never extracted here, but refused all the same. */
    static boolean unsafe(String name) {
        if (name.startsWith("/") || name.startsWith("\\") || name.matches("^[A-Za-z]:.*")) {
            return true;
        }
        return Arrays.stream(name.split("[/\\\\]")).anyMatch(".."::equals);
    }

    private static boolean ignored(String name) {
        String base = name.substring(name.lastIndexOf('/') + 1);
        return name.startsWith("__MACOSX/") || base.startsWith(".") || base.equalsIgnoreCase("Thumbs.db")
                || IGNORED_EXTENSIONS.contains(extension(name));
    }

    static String extension(String name) {
        int dot = name.lastIndexOf('.');
        return dot < 0 || dot < name.lastIndexOf('/') ? "" : name.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    private static String shortName(String name) {
        String base = name.substring(name.lastIndexOf('/') + 1);
        return base.length() > 60 ? base.substring(0, 57) + "..." : base;
    }

    private static String xml(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    private static ApiException bad(String code, String message) {
        return ApiException.badRequest(code, message);
    }

    private static final Pattern CHUNKS = Pattern.compile("\\d+|\\D+");

    /** "page2" before "page10": runs of digits compare as numbers, the rest case-insensitively. */
    static final Comparator<String> NATURAL = (a, b) -> {
        Matcher x = CHUNKS.matcher(a.toLowerCase(Locale.ROOT));
        Matcher y = CHUNKS.matcher(b.toLowerCase(Locale.ROOT));
        while (x.find() && y.find()) {
            String p = x.group();
            String q = y.group();
            int c;
            if (Character.isDigit(p.charAt(0)) && Character.isDigit(q.charAt(0))) {
                String ps = p.replaceFirst("^0+(?=.)", "");
                String qs = q.replaceFirst("^0+(?=.)", "");
                c = ps.length() != qs.length() ? Integer.compare(ps.length(), qs.length()) : ps.compareTo(qs);
            } else {
                c = p.compareTo(q);
            }
            if (c != 0) {
                return c;
            }
        }
        return Integer.compare(a.length(), b.length()) != 0 ? Integer.compare(a.length(), b.length()) : a.compareTo(b);
    };
}
