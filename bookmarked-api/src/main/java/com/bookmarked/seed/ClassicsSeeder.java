package com.bookmarked.seed;

import com.bookmarked.catalog.Author;
import com.bookmarked.catalog.AuthorRepository;
import com.bookmarked.catalog.Book;
import com.bookmarked.catalog.BookFormat;
import com.bookmarked.catalog.BookRepository;
import com.bookmarked.catalog.BookVariant;
import com.bookmarked.catalog.BookVariantRepository;
import com.bookmarked.catalog.CatalogService;
import com.bookmarked.catalog.Category;
import com.bookmarked.catalog.CategoryRepository;
import com.bookmarked.discovery.DiscoveryService;
import com.bookmarked.library.EbookFileService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.cache.CacheManager;
import org.springframework.context.event.EventListener;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.util.List;

/**
 * Puts eight public-domain classics in the shop as e-books, with their full text ready to
 * read: the PDFs are bundled in the app (typeset by BookMarked from the plain texts), so
 * nobody has to find and upload files. Runs in the background after start-up, only adds what
 * is missing (the book, its e-book file, its cover), and never touches a book staff changed.
 * Covers come from Open Library by title and author, when it answers.
 */
@Component
@ConditionalOnProperty(name = "app.seed.classics", havingValue = "true")
public class ClassicsSeeder {

    private static final Logger log = LoggerFactory.getLogger(ClassicsSeeder.class);

    public record Classic(String slug, String title, String author, int year, List<String> categories, String description) {
    }

    public static final List<Classic> CLASSICS = List.of(
            new Classic("emma", "Emma", "Jane Austen", 1815, List.of("classics", "fiction"),
                    "Handsome, clever and rich, Emma Woodhouse is sure she knows best, especially about other people's hearts."),
            new Classic("persuasion", "Persuasion", "Jane Austen", 1817, List.of("classics", "fiction"),
                    "Eight years after she was persuaded to give him up, Anne Elliot meets Captain Wentworth again."),
            new Classic("sense-and-sensibility", "Sense and Sensibility", "Jane Austen", 1811, List.of("classics", "fiction"),
                    "Two sisters, one ruled by her head and one by her heart, find their way after their family loses its home."),
            new Classic("alices-adventures-in-wonderland", "Alice's Adventures in Wonderland", "Lewis Carroll", 1865,
                    List.of("classics", "fantasy"),
                    "Alice follows a White Rabbit down a hole into a world of riddles, tea parties and a furious Queen."),
            new Classic("the-wisdom-of-father-brown", "The Wisdom of Father Brown", "G. K. Chesterton", 1914,
                    List.of("classics", "mystery-thriller"),
                    "Twelve cases for the quiet little priest who solves crimes by understanding the people who commit them."),
            new Classic("the-man-who-was-thursday", "The Man Who Was Thursday", "G. K. Chesterton", 1908,
                    List.of("classics", "mystery-thriller"),
                    "A poet turned detective joins a secret council of anarchists, each named after a day of the week."),
            new Classic("moby-dick", "Moby-Dick", "Herman Melville", 1851, List.of("classics", "fiction"),
                    "Ishmael signs on with Captain Ahab, whose hunt for the white whale becomes an obsession."),
            new Classic("hamlet", "Hamlet", "William Shakespeare", 1603, List.of("classics", "fiction"),
                    "The Prince of Denmark is asked by his father's ghost to avenge a murder. The text keeps its original spelling."));

    static final String PUBLISHER = "BookMarked Classics";
    static final BigDecimal MRP = BigDecimal.valueOf(149);
    static final BigDecimal PRICE = BigDecimal.valueOf(49);

    private final BookRepository books;
    private final BookVariantRepository variants;
    private final AuthorRepository authors;
    private final CategoryRepository categories;
    private final EbookFileService ebookFiles;
    private final DiscoveryService discovery;
    private final CacheManager caches;
    private final TransactionTemplate tx;

    public ClassicsSeeder(BookRepository books, BookVariantRepository variants, AuthorRepository authors,
                          CategoryRepository categories, EbookFileService ebookFiles, DiscoveryService discovery,
                          CacheManager caches, TransactionTemplate tx) {
        this.books = books;
        this.variants = variants;
        this.authors = authors;
        this.categories = categories;
        this.ebookFiles = ebookFiles;
        this.discovery = discovery;
        this.caches = caches;
        this.tx = tx;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void startInBackground() {
        Thread.ofVirtual().name("classics-seeder").start(this::seedAll);
    }

    /** Adds whatever is missing; safe to run on every start. */
    public void seedAll() {
        int added = 0;
        for (Classic c : CLASSICS) {
            try {
                if (seed(c)) {
                    added++;
                }
            } catch (RuntimeException e) {
                log.warn("Couldn't add the classic '{}': {}", c.title(), e.getMessage());
            }
        }
        if (added > 0) {
            var cache = caches.getCache(CatalogService.CATEGORY_CACHE);
            if (cache != null) {
                cache.clear();
            }
            log.info("Classics: {} added or completed", added);
        }
    }

    /** Returns whether anything was added. */
    public boolean seed(Classic c) {
        boolean changed = false;
        Long variantId = tx.execute(s -> books.findBySlug(c.slug())
                .map(b -> b.getVariants().stream().filter(v -> v.getFormat() == BookFormat.EBOOK && v.isActive())
                        .map(BookVariant::getId).findFirst().orElse(null))
                .orElse(null));
        String publisher = tx.execute(s -> books.findBySlug(c.slug()).map(b -> String.valueOf(b.getPublisher())).orElse(null));
        if (publisher != null && !PUBLISHER.equals(publisher)) {
            return false;   // a different book of staff's with the same address: not ours to change
        }
        if (publisher == null) {
            variantId = tx.execute(s -> create(c));
            changed = true;
        }
        if (variantId == null) {
            return changed;   // staff removed the e-book format: leave it that way
        }
        if (!ebookFiles.info(variantId).uploaded()) {
            ebookFiles.uploadBook(variantId, bundled(c.slug()));
            changed = true;
        }
        if (findCover(c)) {
            changed = true;
        }
        return changed;
    }

    private Long create(Classic c) {
        Book book = new Book();
        book.setTitle(c.title());
        book.setSlug(c.slug());
        book.setDescription(c.description() + " A public-domain classic, typeset by BookMarked.");
        book.setLanguage("English");
        book.setPublisher(PUBLISHER);
        book.setPublishedYear(c.year());
        book.getAuthors().add(authors.findFirstByNameIgnoreCase(c.author()).orElseGet(() -> authors.save(new Author(c.author()))));
        classicsCategory();
        book.getCategories().addAll(categories.findBySlugIn(c.categories()));
        BookVariant v = new BookVariant(book, BookFormat.EBOOK);
        v.setIsbn(freeIsbn(CLASSICS.indexOf(c)));
        v.setMrp(MRP);
        v.setSellingPrice(PRICE);
        book.getVariants().add(v);
        book.refreshFromPrice();
        books.save(book);
        books.flush();
        return v.getId();
    }

    /** "Classics", under Fiction when there is one. */
    private void classicsCategory() {
        if (categories.findBySlug("classics").isPresent()) {
            return;
        }
        Category cat = new Category();
        cat.setName("Classics");
        cat.setSlug("classics");
        categories.findBySlug("fiction").ifPresent(cat::setParent);
        categories.save(cat);
    }

    /** A checksum-valid but fictional ISBN-13 (978-0-01-…), skipping any already taken. */
    private String freeIsbn(int index) {
        for (int n = 0; n < 50; n++) {
            String isbn = isbn(900 + index + n * 10);
            if (!variants.existsByIsbn(isbn)) {
                return isbn;
            }
        }
        throw new IllegalStateException("No free ISBN for classic #" + index);
    }

    static String isbn(int serial) {
        String base = String.format("97800%07d", 1_000_000 + serial);
        int sum = 0;
        for (int i = 0; i < 12; i++) {
            sum += (base.charAt(i) - '0') * (i % 2 == 0 ? 1 : 3);
        }
        return base + (10 - sum % 10) % 10;
    }

    /** Sets an Open Library cover when the book has none and a same-title one is found. */
    private boolean findCover(Classic c) {
        boolean missing = Boolean.TRUE.equals(tx.execute(s -> books.findBySlug(c.slug())
                .map(b -> b.getCoverImageUrl() == null || b.getCoverImageUrl().isBlank()).orElse(false)));
        if (!missing) {
            return false;
        }
        String cover;
        try {
            cover = discovery.coverCandidates(c.title(), c.author()).candidates().stream()
                    .filter(DiscoveryService.CoverCandidate::sameTitle)
                    .map(DiscoveryService.CoverCandidate::coverUrl)
                    .findFirst().orElse(null);
        } catch (RuntimeException e) {
            log.info("No cover for '{}' yet: {}", c.title(), e.getMessage());
            return false;
        }
        if (cover == null) {
            return false;
        }
        tx.executeWithoutResult(s -> books.findBySlug(c.slug()).ifPresent(b -> {
            if (b.getCoverImageUrl() == null || b.getCoverImageUrl().isBlank()) {
                b.setCoverImageUrl(cover);
            }
        }));
        return true;
    }

    private static MultipartFile bundled(String slug) {
        String path = "classics/" + slug + ".pdf";
        try (InputStream in = new ClassPathResource(path).getInputStream()) {
            return new BundledFile(slug + ".pdf", in.readAllBytes());
        } catch (IOException e) {
            throw new IllegalStateException("Missing bundled e-book " + path, e);
        }
    }

    /** A PDF from the app's resources, handed to the same upload path staff use. */
    private record BundledFile(String fileName, byte[] bytes) implements MultipartFile {
        @Override
        public String getName() {
            return "file";
        }

        @Override
        public String getOriginalFilename() {
            return fileName;
        }

        @Override
        public String getContentType() {
            return "application/pdf";
        }

        @Override
        public boolean isEmpty() {
            return bytes.length == 0;
        }

        @Override
        public long getSize() {
            return bytes.length;
        }

        @Override
        public byte[] getBytes() {
            return bytes.clone();
        }

        @Override
        public InputStream getInputStream() {
            return new ByteArrayInputStream(bytes);
        }

        @Override
        public void transferTo(File dest) throws IOException {
            Files.write(dest.toPath(), bytes);
        }
    }
}
