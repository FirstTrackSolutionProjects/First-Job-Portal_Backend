USE first_job;

CREATE TABLE IF NOT EXISTS user_otps (
    user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    otp_hash CHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL,
    attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
    last_sent_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_user_otps_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS candidate_profiles (
    user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    highest_qualification VARCHAR(100) NULL,
    institution_name VARCHAR(200) NULL,
    academic_score DECIMAL(8, 2) NULL,
    score_type ENUM('percentage', 'cgpa', 'marks') NULL,
    has_work_experience BOOLEAN NULL DEFAULT NULL,
    resume_storage_key VARCHAR(255) NULL,
    resume_discoverable BOOLEAN NOT NULL DEFAULT FALSE,
    resume_discovery_consent_at TIMESTAMP NULL DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_candidate_profiles_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS candidate_work_experience (
    user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    company_name VARCHAR(200) NOT NULL,
    job_title VARCHAR(150) NOT NULL,
    stipend DECIMAL(11, 2) NULL,
    responsibilities TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_candidate_work_experience_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
