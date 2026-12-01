-- ==============================================================================
-- GhuriGo — Normalized MySQL 8.0 Schema for WAMP Server (localhost:3306)
-- Import via phpMyAdmin or let server.ts bootstrap automatically on startup.
-- ==============================================================================

CREATE DATABASE IF NOT EXISTS `ghurigo`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `ghurigo`;

-- 1. Users & Role-Based Access Control
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `full_name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(191) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('USER', 'ADMIN', 'SUPER_ADMIN') NOT NULL DEFAULT 'USER',
  `permissions_json` TEXT NOT NULL,
  `email_verified` TINYINT(1) NOT NULL DEFAULT 0,
  `status` ENUM('ACTIVE', 'SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
  `phone` VARCHAR(40) NULL,
  `home_city` VARCHAR(100) NULL,
  `bio` TEXT NULL,
  `avatar_url` VARCHAR(512) NULL,
  `avatar_storage_key` VARCHAR(255) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_users_email` (`email`),
  INDEX `idx_users_role` (`role`),
  INDEX `idx_users_verified` (`email_verified`),
  INDEX `idx_users_status` (`status`)
) ENGINE=InnoDB;

-- 2. Sessions (hashed bearer tokens)
CREATE TABLE IF NOT EXISTS `sessions` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `token_hash` VARCHAR(128) NOT NULL UNIQUE,
  `expires_at` DATETIME NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_sessions_user` (`user_id`),
  INDEX `idx_sessions_expires` (`expires_at`),
  CONSTRAINT `fk_sessions_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 3. Email Verification Tokens & Codes (hashed)
CREATE TABLE IF NOT EXISTS `verification_tokens` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `token_hash` VARCHAR(128) NOT NULL UNIQUE,
  `code_hash` VARCHAR(128) NULL,
  `attempts` INT NOT NULL DEFAULT 0,
  `max_attempts` INT NOT NULL DEFAULT 5,
  `expires_at` DATETIME NOT NULL,
  `used_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_verif_user` (`user_id`),
  CONSTRAINT `fk_verif_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 4. Password Reset Tokens (hashed)
CREATE TABLE IF NOT EXISTS `password_reset_tokens` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `token_hash` VARCHAR(128) NOT NULL UNIQUE,
  `expires_at` DATETIME NOT NULL,
  `used_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_reset_user` (`user_id`),
  CONSTRAINT `fk_reset_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 5. Destinations (Bangladesh Domestic Only)
CREATE TABLE IF NOT EXISTS `destinations` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(120) NOT NULL,
  `slug` VARCHAR(140) NOT NULL UNIQUE,
  `division` VARCHAR(80) NOT NULL,
  `short_description` VARCHAR(320) NOT NULL,
  `description` TEXT NOT NULL,
  `location_info` VARCHAR(255) NOT NULL,
  `image_url` VARCHAR(512) NOT NULL,
  `gallery_json` TEXT NOT NULL,
  `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
  `is_popular` TINYINT(1) NOT NULL DEFAULT 0,
  `status` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'PUBLISHED',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_dest_slug` (`slug`),
  INDEX `idx_dest_status` (`status`)
) ENGINE=InnoDB;

-- 6. Transport Companies
CREATE TABLE IF NOT EXISTS `transport_companies` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(140) NOT NULL,
  `category` ENUM('BUS', 'TRAIN', 'AIRPLANE') NOT NULL,
  `logo_url` VARCHAR(512) NULL,
  `description` TEXT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_tcomp_cat` (`category`)
) ENGINE=InnoDB;

-- 7. Transport Options (Sample Routes & Estimated Prices)
CREATE TABLE IF NOT EXISTS `transport_options` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `company_id` INT NOT NULL,
  `source_city` VARCHAR(100) NOT NULL,
  `destination_id` INT NOT NULL,
  `category` ENUM('BUS', 'TRAIN', 'AIRPLANE') NOT NULL,
  `route_name` VARCHAR(180) NOT NULL,
  `estimated_price` DECIMAL(12, 2) NOT NULL,
  `duration_text` VARCHAR(80) NOT NULL,
  `description` TEXT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_transport_route` (`source_city`, `destination_id`),
  INDEX `idx_transport_dest` (`destination_id`),
  CONSTRAINT `fk_transport_company` FOREIGN KEY (`company_id`) REFERENCES `transport_companies`(`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_transport_dest` FOREIGN KEY (`destination_id`) REFERENCES `destinations`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 8. Hotels
CREATE TABLE IF NOT EXISTS `hotels` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `destination_id` INT NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `location_info` VARCHAR(255) NOT NULL,
  `description` TEXT NOT NULL,
  `image_url` VARCHAR(512) NOT NULL,
  `rating_label` VARCHAR(40) NOT NULL DEFAULT '4-Star Sample',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_hotels_dest` (`destination_id`),
  CONSTRAINT `fk_hotels_dest` FOREIGN KEY (`destination_id`) REFERENCES `destinations`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 9. Hotel Room Types (Priced per room per night)
CREATE TABLE IF NOT EXISTS `room_types` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `hotel_id` INT NOT NULL,
  `name` VARCHAR(140) NOT NULL,
  `beds_per_room` INT NOT NULL DEFAULT 2,
  `max_guests` INT NOT NULL DEFAULT 2,
  `price_per_night` DECIMAL(12, 2) NOT NULL,
  `description` TEXT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_rooms_hotel` (`hotel_id`),
  CONSTRAINT `fk_rooms_hotel` FOREIGN KEY (`hotel_id`) REFERENCES `hotels`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 10. User Trips & Server-Validated Budget Estimates
CREATE TABLE IF NOT EXISTS `trips` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `source_location` VARCHAR(120) NOT NULL,
  `destination_id` INT NOT NULL,
  `departure_date` VARCHAR(20) NOT NULL,
  `return_date` VARCHAR(20) NULL,
  `trip_type` ENUM('ONE_WAY', 'ROUND_TRIP') NOT NULL DEFAULT 'ROUND_TRIP',
  `travelers` INT NOT NULL DEFAULT 1,
  `nights` INT NOT NULL DEFAULT 1,
  `transport_option_id` INT NULL,
  `hotel_id` INT NULL,
  `room_type_id` INT NULL,
  `num_rooms` INT NOT NULL DEFAULT 1,
  `transport_cost` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `hotel_cost` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `total_budget` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `cost_per_person` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `status` ENUM('DRAFT', 'SAVED', 'BOOKED') NOT NULL DEFAULT 'SAVED',
  `notes` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_trips_user` (`user_id`),
  INDEX `idx_trips_dest` (`destination_id`),
  INDEX `idx_trips_dep` (`departure_date`),
  CONSTRAINT `fk_trips_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_trips_dest` FOREIGN KEY (`destination_id`) REFERENCES `destinations`(`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_trips_transport` FOREIGN KEY (`transport_option_id`) REFERENCES `transport_options`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_trips_hotel` FOREIGN KEY (`hotel_id`) REFERENCES `hotels`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_trips_room` FOREIGN KEY (`room_type_id`) REFERENCES `room_types`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 11. Travel Bookings & Payment Summaries
CREATE TABLE IF NOT EXISTS `demo_bookings` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `booking_ref` VARCHAR(40) NOT NULL UNIQUE,
  `trip_id` INT NULL,
  `user_id` INT NOT NULL,
  `source_location` VARCHAR(120) NOT NULL,
  `destination_id` INT NOT NULL,
  `destination_name` VARCHAR(120) NOT NULL,
  `departure_date` VARCHAR(20) NOT NULL,
  `return_date` VARCHAR(20) NULL,
  `trip_type` ENUM('ONE_WAY', 'ROUND_TRIP') NOT NULL,
  `travelers` INT NOT NULL,
  `nights` INT NOT NULL,
  `transport_summary` VARCHAR(255) NOT NULL,
  `hotel_summary` VARCHAR(255) NOT NULL,
  `room_summary` VARCHAR(255) NOT NULL,
  `num_rooms` INT NOT NULL,
  `transport_cost` DECIMAL(12, 2) NOT NULL,
  `hotel_cost` DECIMAL(12, 2) NOT NULL,
  `total_cost` DECIMAL(12, 2) NOT NULL,
  `cost_per_person` DECIMAL(12, 2) NOT NULL,
  `status` ENUM('PENDING_PAYMENT', 'CONFIRMED', 'FAILED', 'CANCELLED', 'EXPIRED') NOT NULL DEFAULT 'PENDING_PAYMENT',
  `payment_status` ENUM('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
  `payment_method` ENUM('BKASH', 'NAGAD', 'CARD') NULL,
  `paid_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `currency` VARCHAR(10) NOT NULL DEFAULT 'BDT',
  `confirmed_at` DATETIME NULL,
  `cancelled_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_bookings_user` (`user_id`),
  INDEX `idx_bookings_ref` (`booking_ref`),
  INDEX `idx_bookings_payment_status` (`payment_status`),
  CONSTRAINT `fk_bookings_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_bookings_trip` FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 11b. Persistent User Profile Avatars (DB fallback object storage)
CREATE TABLE IF NOT EXISTS `user_profile_images` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL UNIQUE,
  `storage_key` VARCHAR(255) NOT NULL UNIQUE,
  `mime_type` VARCHAR(80) NOT NULL,
  `size_bytes` INT NOT NULL,
  `image_data` LONGBLOB NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_profile_img_key` (`storage_key`),
  CONSTRAINT `fk_profile_img_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 11c. Payment Transactions (bKash, Nagad, Cards via Gateway Verification)
CREATE TABLE IF NOT EXISTS `payment_transactions` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `booking_id` INT NOT NULL,
  `user_id` INT NOT NULL,
  `tran_id` VARCHAR(80) NOT NULL UNIQUE,
  `payment_method` ENUM('BKASH', 'NAGAD', 'CARD') NOT NULL,
  `gateway_provider` ENUM('SSLCOMMERZ', 'BKASH_DIRECT', 'NAGAD_DIRECT') NOT NULL,
  `amount` DECIMAL(12, 2) NOT NULL,
  `currency` VARCHAR(10) NOT NULL DEFAULT 'BDT',
  `status` ENUM('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
  `gateway_session_key` VARCHAR(255) NULL,
  `gateway_val_id` VARCHAR(255) NULL,
  `gateway_tran_id` VARCHAR(255) NULL,
  `card_type` VARCHAR(100) NULL,
  `card_issuer` VARCHAR(120) NULL,
  `bank_tran_id` VARCHAR(160) NULL,
  `failure_reason` VARCHAR(500) NULL,
  `raw_callback_json` LONGTEXT NULL,
  `verified_at` DATETIME NULL,
  `expires_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_pay_booking` (`booking_id`),
  INDEX `idx_pay_user` (`user_id`),
  INDEX `idx_pay_status` (`status`),
  INDEX `idx_pay_gateway_tran` (`gateway_tran_id`),
  CONSTRAINT `fk_pay_booking` FOREIGN KEY (`booking_id`) REFERENCES `demo_bookings`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pay_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 12. CMS Pages
CREATE TABLE IF NOT EXISTS `cms_pages` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `title` VARCHAR(180) NOT NULL,
  `slug` VARCHAR(140) NOT NULL UNIQUE,
  `meta_title` VARCHAR(180) NULL,
  `meta_description` VARCHAR(320) NULL,
  `status` ENUM('DRAFT', 'PUBLISHED', 'UNPUBLISHED') NOT NULL DEFAULT 'PUBLISHED',
  `published_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_cms_pages_slug` (`slug`),
  INDEX `idx_cms_pages_status` (`status`)
) ENGINE=InnoDB;

-- 13. CMS Sections (Structured JSON Blocks with Draft & Published Snapshots)
CREATE TABLE IF NOT EXISTS `cms_sections` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `page_id` INT NOT NULL,
  `section_key` VARCHAR(80) NOT NULL,
  `section_type` VARCHAR(40) NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_visible` TINYINT(1) NOT NULL DEFAULT 1,
  `draft_content_json` LONGTEXT NOT NULL,
  `published_content_json` LONGTEXT NULL,
  `status` ENUM('DRAFT', 'PUBLISHED', 'UNPUBLISHED') NOT NULL DEFAULT 'PUBLISHED',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_cms_sections_page` (`page_id`, `sort_order`),
  CONSTRAINT `fk_cms_sections_page` FOREIGN KEY (`page_id`) REFERENCES `cms_pages`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 14. CMS Media Library
CREATE TABLE IF NOT EXISTS `cms_media` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `title` VARCHAR(180) NOT NULL,
  `alt_text` VARCHAR(255) NOT NULL,
  `file_name` VARCHAR(255) NOT NULL,
  `file_url` VARCHAR(512) NOT NULL UNIQUE,
  `mime_type` VARCHAR(80) NOT NULL,
  `size_bytes` INT NOT NULL DEFAULT 0,
  `uploaded_by` INT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 15. Navigation Items
CREATE TABLE IF NOT EXISTS `navigation_items` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `label` VARCHAR(80) NOT NULL,
  `url` VARCHAR(255) NOT NULL,
  `parent_id` INT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 16. Footer Settings
CREATE TABLE IF NOT EXISTS `footer_settings` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `description` TEXT NOT NULL,
  `links_json` TEXT NOT NULL,
  `contact_email` VARCHAR(160) NOT NULL,
  `contact_phone` VARCHAR(60) NOT NULL,
  `contact_address` VARCHAR(255) NOT NULL,
  `social_json` TEXT NOT NULL,
  `copyright_text` VARCHAR(255) NOT NULL,
  `is_visible` TINYINT(1) NOT NULL DEFAULT 1,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 17. Website Global Settings
CREATE TABLE IF NOT EXISTS `website_settings` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `site_name` VARCHAR(120) NOT NULL,
  `tagline` VARCHAR(255) NOT NULL,
  `logo_url` VARCHAR(512) NULL,
  `favicon_url` VARCHAR(512) NULL,
  `contact_email` VARCHAR(160) NOT NULL,
  `contact_phone` VARCHAR(60) NOT NULL,
  `social_json` TEXT NOT NULL,
  `default_meta_title` VARCHAR(180) NOT NULL,
  `default_meta_description` VARCHAR(320) NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 18. Contact Messages
CREATE TABLE IF NOT EXISTS `contact_messages` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `subject` VARCHAR(180) NOT NULL,
  `message` TEXT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 19. Admin Audit Logs
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `admin_user_id` INT NULL,
  `admin_email` VARCHAR(191) NOT NULL,
  `action_type` VARCHAR(80) NOT NULL,
  `resource_type` VARCHAR(80) NOT NULL,
  `resource_id` VARCHAR(80) NULL,
  `metadata_json` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_audit_action` (`action_type`),
  INDEX `idx_audit_created` (`created_at`)
) ENGINE=InnoDB;

-- 20. Dynamic Email Gateway Settings (Admin-Managed SMTP Configuration)
CREATE TABLE IF NOT EXISTS `email_gateway_settings` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `provider` ENUM('GMAIL_SMTP', 'CUSTOM_SMTP', 'SMTP_COMPATIBLE', 'BREVO_API') NOT NULL DEFAULT 'GMAIL_SMTP',
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `smtp_host` VARCHAR(191) NOT NULL DEFAULT 'smtp.gmail.com',
  `smtp_port` INT NOT NULL DEFAULT 587,
  `smtp_username` VARCHAR(191) NULL,
  `smtp_password_encrypted` TEXT NULL,
  `encryption_method` ENUM('NONE', 'STARTTLS', 'TLS_SSL') NOT NULL DEFAULT 'STARTTLS',
  `sender_email` VARCHAR(191) NOT NULL DEFAULT 'noreply@ghurigo.local',
  `sender_name` VARCHAR(120) NOT NULL DEFAULT 'GhuriGo',
  `reply_to_email` VARCHAR(191) NULL,
  `verification_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `verification_code_expiry_minutes` INT NOT NULL DEFAULT 15,
  `resend_cooldown_seconds` INT NOT NULL DEFAULT 60,
  `max_verification_attempts` INT NOT NULL DEFAULT 5,
  `test_email_address` VARCHAR(191) NULL,
  `last_test_status` ENUM('SUCCESS', 'FAILED') NULL,
  `last_test_message` VARCHAR(500) NULL,
  `last_tested_at` DATETIME NULL,
  `updated_by_email` VARCHAR(191) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;
