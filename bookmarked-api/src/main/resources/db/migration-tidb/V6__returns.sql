-- TiDB copy of db/migration/V6__returns.sql. Differences: the foreign key is added in its own ALTER (TiDB can't add one in a multi-change ALTER).

-- Step 5: returns queue for staff, and who last handled each return
ALTER TABLE returns ADD COLUMN handled_by BIGINT NULL;
ALTER TABLE returns ADD CONSTRAINT fk_returns_staff FOREIGN KEY (handled_by) REFERENCES users (id);
CREATE INDEX idx_returns_status ON returns (status, requested_at);
