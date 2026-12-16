-- Brgy. 4 Poblacion portal - MySQL / MariaDB schema
-- Run this in MySQL Workbench (File > Open SQL Script > lightning bolt), or let server.py create it for you.
CREATE DATABASE IF NOT EXISTS barangay CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE barangay;

CREATE TABLE IF NOT EXISTS users (
  username      VARCHAR(64)  NOT NULL PRIMARY KEY,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('admin','resident') NOT NULL,
  first_name    VARCHAR(100) NULL,
  last_name     VARCHAR(100) NULL,
  display_name  VARCHAR(255) NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS residents (
  id BIGINT NOT NULL PRIMARY KEY, seq BIGINT NOT NULL AUTO_INCREMENT UNIQUE,
  first_name VARCHAR(100), middle_name VARCHAR(100), last_name VARCHAR(100), suffix VARCHAR(20),
  gender VARCHAR(30), civil VARCHAR(30), purok VARCHAR(100), contact VARCHAR(40),
  date_registered VARCHAR(40), extra LONGTEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS officials (
  id BIGINT NOT NULL PRIMARY KEY, seq BIGINT NOT NULL AUTO_INCREMENT UNIQUE,
  name VARCHAR(255), position VARCHAR(150), committee VARCHAR(150), status VARCHAR(30),
  start_date VARCHAR(40), extra LONGTEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS certificate_requests (
  id BIGINT NOT NULL PRIMARY KEY, seq BIGINT NOT NULL AUTO_INCREMENT UNIQUE,
  ref VARCHAR(40), username VARCHAR(64), resident_name VARCHAR(255), cert_type VARCHAR(100),
  purpose TEXT, qty INT NOT NULL DEFAULT 1, request_date VARCHAR(40), status VARCHAR(30),
  note TEXT, approved_by VARCHAR(255), approved_at VARCHAR(40), extra LONGTEXT,
  INDEX (username), INDEX (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS businesses (
  id VARCHAR(40) NOT NULL PRIMARY KEY, seq BIGINT NOT NULL AUTO_INCREMENT UNIQUE,
  name VARCHAR(255), owner VARCHAR(255), contact VARCHAR(40), address VARCHAR(255),
  permit_no VARCHAR(100), reg_date VARCHAR(40), status VARCHAR(30), extra LONGTEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS business_documents (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, business_id VARCHAR(40) NOT NULL,
  name VARCHAR(255), payload LONGTEXT,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS announcements (
  id VARCHAR(40) NOT NULL PRIMARY KEY, seq BIGINT NOT NULL AUTO_INCREMENT UNIQUE,
  title VARCHAR(255), category VARCHAR(100), body TEXT, pub_date VARCHAR(40), exp_date VARCHAR(40),
  status VARCHAR(30), extra LONGTEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS announcement_views (
  announcement_id VARCHAR(40) NOT NULL, username VARCHAR(64) NOT NULL,
  name VARCHAR(255), viewed_at VARCHAR(40),
  PRIMARY KEY (announcement_id, username),
  FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS account_verifications (
  username VARCHAR(64) NOT NULL PRIMARY KEY, status VARCHAR(30) NOT NULL DEFAULT 'Unverified',
  id_image LONGTEXT NULL,
  FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS audit_log (
  id VARCHAR(40) NOT NULL PRIMARY KEY, seq BIGINT NOT NULL AUTO_INCREMENT UNIQUE,
  logged_at VARCHAR(40), account VARCHAR(255), action VARCHAR(255), target VARCHAR(255),
  result VARCHAR(255), extra LONGTEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS settings (
  name VARCHAR(64) NOT NULL PRIMARY KEY, value LONGTEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
