-- TiDB copy of db/migration/V10__purchases_on_shelves.sql (identical: the foreign key is already a separate ALTER).

-- Books you buy land on your shelves (My Library) by themselves.
--
-- is_new marks an item added from an order that you haven't looked at yet ("new book
-- added"); it clears when you open My Library and dismiss the note, or edit the item.
-- library_purchase_sync records that a reader's older orders (from before this
-- feature) have been copied onto their shelves once, so removing such a book later
-- doesn't bring it back.

ALTER TABLE library_items ADD COLUMN is_new BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE library_purchase_sync (
    user_id   BIGINT      NOT NULL PRIMARY KEY,
    synced_at DATETIME(6) NOT NULL
);

ALTER TABLE library_purchase_sync
    ADD CONSTRAINT fk_lps_user FOREIGN KEY (user_id) REFERENCES users (id);
