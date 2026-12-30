CREATE DATABASE IF NOT EXISTS first_job;
USE first_job;

CREATE TABLE IF NOT EXISTS users (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(150) NULL DEFAULT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    phone VARCHAR(20) NULL DEFAULT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('seeker', 'employer', 'admin', 'superadmin') NOT NULL DEFAULT 'seeker',
    preferred_language VARCHAR(32) NOT NULL DEFAULT 'en',
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    deleted_at TIMESTAMP NULL DEFAULT NULL,
    last_active_at TIMESTAMP NULL DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
               ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_users_role_is_active (role, is_active)
);

ALTER TABLE users
    MODIFY role ENUM('seeker', 'recruiter', 'employer', 'admin', 'superadmin')
    NOT NULL DEFAULT 'seeker';

UPDATE users SET role = 'employer' WHERE role = 'recruiter';

ALTER TABLE users
    MODIFY role ENUM('seeker', 'employer', 'admin', 'superadmin')
    NOT NULL DEFAULT 'seeker';
