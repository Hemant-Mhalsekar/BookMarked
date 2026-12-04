-- TiDB copy of db/migration/V15__demo_accounts.sql (identical).

-- Shared demo logins for visitors (a customer and a read-only admin). They can be used but
-- not changed: no new password, email, phone or name, no deleting, no lockout.
ALTER TABLE users ADD COLUMN is_demo BOOLEAN NOT NULL DEFAULT FALSE;

-- The demo admin's login is public, so it must not see real customers' names, phones and
-- addresses: no order access, only the catalogue and dashboards.
DELETE rp FROM role_permissions rp
JOIN roles r ON r.id = rp.role_id
JOIN permissions p ON p.id = rp.permission_id
WHERE r.name = 'DEMO_ADMIN' AND p.name = 'ORDER_READ';
