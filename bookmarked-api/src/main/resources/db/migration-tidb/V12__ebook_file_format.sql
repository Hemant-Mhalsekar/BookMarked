-- TiDB copy of db/migration/V12__ebook_file_format.sql (identical).

-- E-books can be PDFs or CBZ comics (a zip of page images). The sample is always in
-- the same format as the book.

ALTER TABLE ebook_files ADD COLUMN file_format VARCHAR(8) NOT NULL DEFAULT 'PDF';
