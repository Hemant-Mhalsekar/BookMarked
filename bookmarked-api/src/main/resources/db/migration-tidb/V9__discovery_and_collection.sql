-- TiDB copy of db/migration/V9__discovery_and_collection.sql (identical: plain CREATE TABLEs work on TiDB).

-- Discovery and the personal collection (My Library beyond purchased e-books).
--
-- A work is the book as a piece of writing; an edition is one published form of it
-- (ISBN, publisher, format). Works found through external metadata sources are shared
-- between users; manual entries belong to the user who typed them (owner_user_id) and
-- are never matched for anyone else. A work may point at the store's own book when a
-- reliable ISBN match exists, without becoming a store product.

CREATE TABLE works (
    id                   BIGINT AUTO_INCREMENT PRIMARY KEY,
    title                VARCHAR(255)  NOT NULL,
    subtitle             VARCHAR(255),
    authors              VARCHAR(500),
    description          TEXT,
    cover_url            VARCHAR(500),
    first_published_year SMALLINT,
    source               VARCHAR(20)   NOT NULL,
    source_ref           VARCHAR(80),
    book_id              BIGINT NULL,
    owner_user_id        BIGINT NULL,
    created_at           DATETIME(6)   NOT NULL,
    updated_at           DATETIME(6)   NOT NULL,
    CONSTRAINT fk_works_book FOREIGN KEY (book_id) REFERENCES books (id),
    CONSTRAINT fk_works_owner FOREIGN KEY (owner_user_id) REFERENCES users (id),
    CONSTRAINT uq_works_source UNIQUE (source, source_ref),
    INDEX idx_works_book (book_id)
);

CREATE TABLE editions (
    id             BIGINT AUTO_INCREMENT PRIMARY KEY,
    work_id        BIGINT       NOT NULL,
    isbn13         VARCHAR(13),
    isbn10         VARCHAR(10),
    title          VARCHAR(255) NOT NULL,
    publisher      VARCHAR(255),
    published_date VARCHAR(20),
    page_count     INT,
    language       VARCHAR(16),
    format         VARCHAR(10)  NOT NULL,
    cover_url      VARCHAR(500),
    source         VARCHAR(20)  NOT NULL,
    source_ref     VARCHAR(80),
    info_url       VARCHAR(500),
    fetched_at     DATETIME(6)  NOT NULL,
    CONSTRAINT fk_editions_work FOREIGN KEY (work_id) REFERENCES works (id),
    CONSTRAINT uq_editions_isbn13 UNIQUE (isbn13),
    INDEX idx_editions_work (work_id)
);

CREATE TABLE library_items (
    id               BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id          BIGINT        NOT NULL,
    work_id          BIGINT        NOT NULL,
    edition_id       BIGINT NULL,
    status           VARCHAR(16)   NOT NULL,
    ownership        VARCHAR(10)   NOT NULL,
    rating           TINYINT NULL,
    notes            VARCHAR(2000),
    progress_percent TINYINT NULL,
    current_page     INT NULL,
    added_via        VARCHAR(10)   NOT NULL,
    started_at       DATETIME(6) NULL,
    finished_at      DATETIME(6) NULL,
    created_at       DATETIME(6)   NOT NULL,
    updated_at       DATETIME(6)   NOT NULL,
    CONSTRAINT fk_li_user FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT fk_li_work FOREIGN KEY (work_id) REFERENCES works (id),
    CONSTRAINT fk_li_edition FOREIGN KEY (edition_id) REFERENCES editions (id),
    CONSTRAINT uq_li_user_work UNIQUE (user_id, work_id),
    INDEX idx_li_user_status (user_id, status, updated_at)
);
