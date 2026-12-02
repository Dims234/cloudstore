-- ============================================================================
-- CloudStore — E-Commerce & Cloud Inventory System
-- MySQL 8.0+ / Amazon RDS Production Database Schema
-- ============================================================================

CREATE DATABASE IF NOT EXISTS cloudstore_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE cloudstore_db;

-- 1. Tabel Users (Role-Based Access Control: admin & customer)
CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'customer') NOT NULL DEFAULT 'customer',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_email (email),
  INDEX idx_users_role (role)
) ENGINE=InnoDB;

-- 2. Tabel Categories
CREATE TABLE IF NOT EXISTS categories (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  slug VARCHAR(120) NOT NULL UNIQUE,
  description VARCHAR(255) DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3. Tabel Products
CREATE TABLE IF NOT EXISTS products (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category_id INT UNSIGNED NOT NULL,
  sku VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  price DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  stock INT UNSIGNED NOT NULL DEFAULT 0,
  image_url VARCHAR(512) NOT NULL DEFAULT '',
  image_key VARCHAR(512) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_products_category
    FOREIGN KEY (category_id) REFERENCES categories(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  INDEX idx_products_category (category_id),
  INDEX idx_products_stock (stock),
  INDEX idx_products_name (name)
) ENGINE=InnoDB;

-- 4. Tabel Orders
CREATE TABLE IF NOT EXISTS orders (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_code VARCHAR(32) NOT NULL UNIQUE,
  user_id INT UNSIGNED DEFAULT NULL,
  customer_name VARCHAR(120) NOT NULL,
  customer_email VARCHAR(160) NOT NULL,
  shipping_address TEXT NOT NULL,
  total_amount DECIMAL(14, 2) NOT NULL,
  payment_method ENUM('QRIS', 'Virtual Account', 'COD') NOT NULL DEFAULT 'QRIS',
  payment_status ENUM('Menunggu Pembayaran', 'Lunas', 'COD') NOT NULL DEFAULT 'Menunggu Pembayaran',
  payment_reference VARCHAR(100) DEFAULT NULL,
  status ENUM('Pending', 'Diproses', 'Selesai') NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_orders_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  INDEX idx_orders_status (status),
  INDEX idx_orders_user (user_id),
  INDEX idx_orders_created (created_at)
) ENGINE=InnoDB;

-- 5. Tabel Order Items
CREATE TABLE IF NOT EXISTS order_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  product_name VARCHAR(180) NOT NULL,
  sku VARCHAR(64) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  unit_price DECIMAL(14, 2) NOT NULL,
  subtotal DECIMAL(14, 2) NOT NULL,
  CONSTRAINT fk_order_items_order
    FOREIGN KEY (order_id) REFERENCES orders(id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_order_items_product
    FOREIGN KEY (product_id) REFERENCES products(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  INDEX idx_order_items_order (order_id)
) ENGINE=InnoDB;

-- ============================================================================
-- Seed Data Awal: Kategori, 8 Produk CloudStore, & Akun Contoh
-- ============================================================================

INSERT INTO categories (id, name, slug, description) VALUES
  (1, 'Peripherals', 'peripherals', 'Perangkat input presisi untuk produktivitas meja kerja.'),
  (2, 'Audio Studio', 'audio-studio', 'Headphone dan monitor audio referensi ruang kerja.'),
  (3, 'Connectivity', 'connectivity', 'Docking hub Thunderbolt, jaringan mesh, dan penyimpanan NAS.'),
  (4, 'Workspace', 'workspace', 'Pencahayaan arsitektural dan aksesori meja minimalis.')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO products (id, category_id, sku, name, description, price, stock, image_url) VALUES
  (1, 1, 'CS-KBD-075', 'Keychron CNC-75 Wireless', 'Keyboard mekanikal wireless 75% berbahan aluminium CNC anodized dengan keycaps PBT matte dan gasket mount.', 1850000.00, 18, '/src/assets/images/product_mech_keyboard_1796210550900.jpg'),
  (2, 2, 'CS-AUD-210', 'StudioReference ANC-Pro', 'Headphone studio wireless brushed aluminium dengan peredam bising aktif adaptif dan driver neodymium 45mm.', 2490000.00, 12, '/src/assets/images/product_studio_headphones_1796210551366.jpg'),
  (3, 3, 'CS-CON-400', 'AeroDock Thunderbolt 4', 'Docking station desktop 12-in-1 berbahan aluminium space-gray dengan dukungan dual display 4K dan 96W PD.', 3150000.00, 3, '/src/assets/images/product_usb_hub_1796210551754.jpg'),
  (4, 4, 'CS-WKS-108', 'Lumen Cantilever Task Lamp', 'Lampu meja LED kantilever aluminium matte black dengan indeks akurasi warna CRI 97+ dan dimmer sentuh presisi.', 1290000.00, 9, '/src/assets/images/product_desk_lamp_1796210551421.jpg'),
  (5, 1, 'CS-KBD-092', 'Vektor Sculpt Wireless Mouse', 'Mouse ergonomis presisi tinggi dengan sensor optik 8000 DPI, scroll wheel magnetik, dan koneksi multi-host.', 980000.00, 24, '/src/assets/images/product_ergonomic_mouse_1796210552196.jpg'),
  (6, 3, 'CS-CON-880', 'AuroraCloud AC-200 2-Bay NAS', 'Server penyimpanan personal cloud 2-bay berbahan brushed aluminium dengan sinkronisasi S3 dan enkripsi hardware.', 4650000.00, 2, '/src/assets/images/product_nas_enclosure_1796210552523.jpg'),
  (7, 3, 'CS-CON-710', 'CloudMesh Wi-Fi 7 Gateway', 'Router tri-band Wi-Fi 7 dengan port WAN 10GbE dan manajemen trafik otomatis untuk kantor modern.', 2750000.00, 4, 'svg:router'),
  (8, 4, 'CS-WKS-045', 'Merino Acoustic Desk Mat XL', 'Alas meja wol merino premium dengan dasar karet alami anti-slip dan jahitan tepi presisi.', 450000.00, 31, 'svg:deskmat')
ON DUPLICATE KEY UPDATE name = VALUES(name);

-- Catatan Keamanan Akun Default MySQL:
-- Pada deployment MySQL langsung, generate bcrypt hash dengan:
-- node -e "console.log(require('bcryptjs').hashSync('PasswordAnda', 12))"
-- Contoh akun customer & admin (ganti hash sebelum produksi):
-- INSERT INTO users (name, email, password_hash, role) VALUES
--   ('Administrator CloudStore', 'admin@cloudstore.id', '$2b$12$REPLACE_WITH_BCRYPT_HASH', 'admin'),
--   ('Budi Santoso', 'customer@cloudstore.id', '$2b$12$REPLACE_WITH_BCRYPT_HASH', 'customer');
