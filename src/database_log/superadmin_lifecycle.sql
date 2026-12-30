USE first_job;

SET @has_users_deleted_at = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'deleted_at'
);
SET @users_deleted_at_sql = IF(@has_users_deleted_at = 0,
    'ALTER TABLE users ADD COLUMN deleted_at TIMESTAMP NULL DEFAULT NULL', 'SELECT 1');
PREPARE users_deleted_at_stmt FROM @users_deleted_at_sql;
EXECUTE users_deleted_at_stmt;
DEALLOCATE PREPARE users_deleted_at_stmt;

SET @has_companies_is_active = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'companies' AND column_name = 'is_active'
);
SET @companies_is_active_sql = IF(@has_companies_is_active = 0,
    'ALTER TABLE companies ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE', 'SELECT 1');
PREPARE companies_is_active_stmt FROM @companies_is_active_sql;
EXECUTE companies_is_active_stmt;
DEALLOCATE PREPARE companies_is_active_stmt;

SET @has_companies_deleted_at = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'companies' AND column_name = 'deleted_at'
);
SET @companies_deleted_at_sql = IF(@has_companies_deleted_at = 0,
    'ALTER TABLE companies ADD COLUMN deleted_at TIMESTAMP NULL DEFAULT NULL', 'SELECT 1');
PREPARE companies_deleted_at_stmt FROM @companies_deleted_at_sql;
EXECUTE companies_deleted_at_stmt;
DEALLOCATE PREPARE companies_deleted_at_stmt;
