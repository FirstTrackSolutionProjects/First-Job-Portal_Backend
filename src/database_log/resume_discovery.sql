USE first_job;

SET @has_resume_discoverable = (
    SELECT COUNT(*)
    FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'candidate_profiles'
      AND column_name = 'resume_discoverable'
);
SET @resume_discoverable_sql = IF(
    @has_resume_discoverable = 0,
    'ALTER TABLE candidate_profiles ADD COLUMN resume_discoverable BOOLEAN NOT NULL DEFAULT FALSE',
    'SELECT 1'
);
PREPARE resume_discoverable_stmt FROM @resume_discoverable_sql;
EXECUTE resume_discoverable_stmt;
DEALLOCATE PREPARE resume_discoverable_stmt;

SET @has_resume_discovery_consent_at = (
    SELECT COUNT(*)
    FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'candidate_profiles'
      AND column_name = 'resume_discovery_consent_at'
);
SET @resume_discovery_consent_at_sql = IF(
    @has_resume_discovery_consent_at = 0,
    'ALTER TABLE candidate_profiles ADD COLUMN resume_discovery_consent_at TIMESTAMP NULL DEFAULT NULL',
    'SELECT 1'
);
PREPARE resume_discovery_consent_at_stmt FROM @resume_discovery_consent_at_sql;
EXECUTE resume_discovery_consent_at_stmt;
DEALLOCATE PREPARE resume_discovery_consent_at_stmt;
