-- TiDB copy of db/migration/V14__series.sql (identical: the foreign keys are already separate ALTERs).

-- Series and their reading order ("Book 2 of 5"), kept by staff. A book can be in more than
-- one series (say, a trilogy and a wider saga); its place is a position plus an optional
-- label such as "1.5" or "Prequel".

CREATE TABLE series (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(160)  NOT NULL,
    slug        VARCHAR(180)  NOT NULL,
    description VARCHAR(2000) NULL,
    created_at  DATETIME(6)   NOT NULL,
    updated_at  DATETIME(6)   NOT NULL,
    CONSTRAINT uq_series_slug UNIQUE (slug)
);

CREATE TABLE series_books (
    series_id BIGINT      NOT NULL,
    book_id   BIGINT      NOT NULL,
    position  INT         NOT NULL,
    label     VARCHAR(20) NULL,
    PRIMARY KEY (series_id, book_id),
    CONSTRAINT uq_series_position UNIQUE (series_id, position),
    INDEX idx_series_books_book (book_id)
);

ALTER TABLE series_books
    ADD CONSTRAINT fk_sb_series FOREIGN KEY (series_id) REFERENCES series (id) ON DELETE CASCADE;

ALTER TABLE series_books
    ADD CONSTRAINT fk_sb_book FOREIGN KEY (book_id) REFERENCES books (id);
