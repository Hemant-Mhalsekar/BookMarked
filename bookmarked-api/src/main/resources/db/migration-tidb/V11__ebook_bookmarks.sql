-- TiDB copy of db/migration/V11__ebook_bookmarks.sql (identical: the foreign keys are already separate ALTERs).

-- Bookmarks inside purchased e-books (the reader's ribbon), one per page per reader,
-- kept on the server so they follow you across devices like reading progress.

CREATE TABLE ebook_bookmarks (
    id         BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id    BIGINT       NOT NULL,
    variant_id BIGINT       NOT NULL,
    page       INT          NOT NULL,
    label      VARCHAR(120) NULL,
    created_at DATETIME(6)  NOT NULL,
    CONSTRAINT uq_ebook_bookmark UNIQUE (user_id, variant_id, page)
);

ALTER TABLE ebook_bookmarks
    ADD CONSTRAINT fk_eb_user FOREIGN KEY (user_id) REFERENCES users (id);

ALTER TABLE ebook_bookmarks
    ADD CONSTRAINT fk_eb_variant FOREIGN KEY (variant_id) REFERENCES book_variants (id);
