USE first_job;

CREATE TABLE IF NOT EXISTS employer_subscriptions (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    company_id BIGINT UNSIGNED NOT NULL,
    stripe_subscription_id VARCHAR(255) NOT NULL,
    stripe_customer_id VARCHAR(255) NULL,
    status ENUM('active', 'trialing', 'past_due', 'canceled', 'incomplete', 'unpaid') NOT NULL,
    current_period_end TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_employer_subscription_stripe (stripe_subscription_id),
    KEY idx_employer_subscription_company (company_id, status, current_period_end),
    CONSTRAINT fk_employer_subscription_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
);
