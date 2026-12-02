import fs from 'fs';
import path from 'path';
import mysql, { Pool, PoolConnection, RowDataPacket, ResultSetHeader } from 'mysql2/promise';

export interface UserRecord {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: 'admin' | 'customer';
  created_at: string;
}

export interface CategoryRecord {
  id: number;
  name: string;
  slug: string;
  description: string;
  created_at: string;
}

export interface ProductRecord {
  id: number;
  category_id: number;
  category_name?: string;
  sku: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  image_url: string;
  image_key: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderItemRecord {
  id: number;
  order_id: number;
  product_id: number;
  product_name: string;
  sku: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export interface OrderRecord {
  id: number;
  order_code: string;
  user_id: number | null;
  customer_name: string;
  customer_email: string;
  shipping_address: string;
  total_amount: number;
  payment_method: 'QRIS' | 'Virtual Account' | 'COD';
  payment_status: 'Menunggu Pembayaran' | 'Lunas' | 'COD';
  payment_reference: string | null;
  status: 'Pending' | 'Diproses' | 'Selesai';
  created_at: string;
  updated_at: string;
  items?: OrderItemRecord[];
}

interface LocalDatabaseState {
  users: UserRecord[];
  categories: CategoryRecord[];
  products: ProductRecord[];
  orders: OrderRecord[];
  order_items: OrderItemRecord[];
  counters: {
    users: number;
    categories: number;
    products: number;
    orders: number;
    order_items: number;
  };
}

let mysqlPool: Pool | null = null;
let activeDbMode: 'mysql' | 'local-store' = 'local-store';

const LOCAL_DATA_DIR = path.resolve(process.cwd(), 'data');
const LOCAL_DATA_FILE = path.resolve(LOCAL_DATA_DIR, 'cloudstore-local.json');

function createSeedState(): LocalDatabaseState {
  const now = new Date().toISOString();
  const dayAgo = new Date(Date.now() - 86400000).toISOString();
  const twoDaysAgo = new Date(Date.now() - 2 * 86400000).toISOString();

  return {
    users: [],
    categories: [
      {
        id: 1,
        name: 'Peripherals',
        slug: 'peripherals',
        description: 'Perangkat input presisi untuk produktivitas meja kerja.',
        created_at: twoDaysAgo,
      },
      {
        id: 2,
        name: 'Audio Studio',
        slug: 'audio-studio',
        description: 'Headphone dan monitor audio referensi ruang kerja.',
        created_at: twoDaysAgo,
      },
      {
        id: 3,
        name: 'Connectivity',
        slug: 'connectivity',
        description: 'Docking hub Thunderbolt, jaringan mesh, dan penyimpanan NAS.',
        created_at: twoDaysAgo,
      },
      {
        id: 4,
        name: 'Workspace',
        slug: 'workspace',
        description: 'Pencahayaan arsitektural dan aksesori meja minimalis.',
        created_at: twoDaysAgo,
      },
    ],
    products: [
      {
        id: 1,
        category_id: 1,
        sku: 'CS-KBD-075',
        name: 'Keychron CNC-75 Wireless',
        description:
          'Keyboard mekanikal wireless 75% berbahan aluminium CNC anodized dengan keycaps PBT matte, gasket mount, dan baterai 4000mAh.',
        price: 1850000,
        stock: 18,
        image_url: '/src/assets/images/product_mech_keyboard_1796210550900.jpg',
        image_key: null,
        created_at: twoDaysAgo,
        updated_at: now,
      },
      {
        id: 2,
        category_id: 2,
        sku: 'CS-AUD-210',
        name: 'StudioReference ANC-Pro',
        description:
          'Headphone studio wireless brushed aluminium dengan peredam bising aktif adaptif dan driver neodymium 45mm beresolusi tinggi.',
        price: 2490000,
        stock: 12,
        image_url: '/src/assets/images/product_studio_headphones_1796210551366.jpg',
        image_key: null,
        created_at: twoDaysAgo,
        updated_at: now,
      },
      {
        id: 3,
        category_id: 3,
        sku: 'CS-CON-400',
        name: 'AeroDock Thunderbolt 4',
        description:
          'Docking station desktop 12-in-1 berbahan aluminium space-gray dengan dukungan dual display 4K 60Hz, Ethernet 2.5GbE, dan 96W Power Delivery.',
        price: 3150000,
        stock: 3,
        image_url: '/src/assets/images/product_usb_hub_1796210551754.jpg',
        image_key: null,
        created_at: twoDaysAgo,
        updated_at: now,
      },
      {
        id: 4,
        category_id: 4,
        sku: 'CS-WKS-108',
        name: 'Lumen Cantilever Task Lamp',
        description:
          'Lampu meja LED kantilever aluminium matte black dengan indeks akurasi warna CRI 97+, suhu warna 3000K-5500K, dan dimmer presisi.',
        price: 1290000,
        stock: 9,
        image_url: '/src/assets/images/product_desk_lamp_1796210551421.jpg',
        image_key: null,
        created_at: twoDaysAgo,
        updated_at: now,
      },
      {
        id: 5,
        category_id: 1,
        sku: 'CS-KBD-092',
        name: 'Vektor Sculpt Wireless Mouse',
        description:
          'Mouse ergonomis presisi tinggi dengan sensor optik 8000 DPI, scroll wheel elektromagnetik, dan konektivitas multi-device USB-C.',
        price: 980000,
        stock: 24,
        image_url: '/src/assets/images/product_ergonomic_mouse_1796210552196.jpg',
        image_key: null,
        created_at: twoDaysAgo,
        updated_at: now,
      },
      {
        id: 6,
        category_id: 3,
        sku: 'CS-CON-880',
        name: 'AuroraCloud AC-200 2-Bay NAS',
        description:
          'Server penyimpanan personal cloud 2-bay berbahan brushed aluminium dengan dukungan sinkronisasi S3 otomatis dan enkripsi hardware.',
        price: 4650000,
        stock: 2,
        image_url: '/src/assets/images/product_nas_enclosure_1796210552523.jpg',
        image_key: null,
        created_at: twoDaysAgo,
        updated_at: now,
      },
      {
        id: 7,
        category_id: 3,
        sku: 'CS-CON-710',
        name: 'CloudMesh Wi-Fi 7 Gateway',
        description:
          'Router enterprise tri-band Wi-Fi 7 dengan port WAN/LAN 10GbE dan manajemen prioritas paket untuk workstation cloud.',
        price: 2750000,
        stock: 4,
        image_url: 'svg:router',
        image_key: null,
        created_at: twoDaysAgo,
        updated_at: now,
      },
      {
        id: 8,
        category_id: 4,
        sku: 'CS-WKS-045',
        name: 'Merino Acoustic Desk Mat XL',
        description:
          'Alas meja wol merino premium berukuran 900x400mm dengan dasar karet alami anti-slip untuk meredam resonansi keyboard mekanikal.',
        price: 450000,
        stock: 31,
        image_url: 'svg:deskmat',
        image_key: null,
        created_at: twoDaysAgo,
        updated_at: now,
      },
    ],
    orders: [
      {
        id: 1,
        order_code: 'CS-202612-1001',
        user_id: null,
        customer_name: 'Nadia Kusuma',
        customer_email: 'nadia.kusuma@studio.id',
        shipping_address: 'Jl. Senopati No. 48, Kebayoran Baru, Jakarta Selatan 12190',
        total_amount: 4340000,
        payment_method: 'QRIS',
        payment_status: 'Lunas',
        payment_reference: 'QRIS-202612-1001',
        status: 'Selesai',
        created_at: twoDaysAgo,
        updated_at: dayAgo,
      },
      {
        id: 2,
        order_code: 'CS-202612-1002',
        user_id: null,
        customer_name: 'Raka Pratama',
        customer_email: 'raka@arsitekdigital.id',
        shipping_address: 'Jl. Dago Pakar Barat No. 12, Bandung 40198',
        total_amount: 4650000,
        payment_method: 'Virtual Account',
        payment_status: 'Lunas',
        payment_reference: 'BCA 880108121002',
        status: 'Diproses',
        created_at: dayAgo,
        updated_at: dayAgo,
      },
      {
        id: 3,
        order_code: 'CS-202612-1003',
        user_id: null,
        customer_name: 'Sinta Wijaya',
        customer_email: 'sinta.w@fintech.co.id',
        shipping_address: 'Jl. Raya Darmo Permai II No. 7, Surabaya 60226',
        total_amount: 2270000,
        payment_method: 'QRIS',
        payment_status: 'Menunggu Pembayaran',
        payment_reference: 'QRIS-202612-1003',
        status: 'Pending',
        created_at: now,
        updated_at: now,
      },
    ],
    order_items: [
      {
        id: 1,
        order_id: 1,
        product_id: 1,
        product_name: 'Keychron CNC-75 Wireless',
        sku: 'CS-KBD-075',
        quantity: 1,
        unit_price: 1850000,
        subtotal: 1850000,
      },
      {
        id: 2,
        order_id: 1,
        product_id: 2,
        product_name: 'StudioReference ANC-Pro',
        sku: 'CS-AUD-210',
        quantity: 1,
        unit_price: 2490000,
        subtotal: 2490000,
      },
      {
        id: 3,
        order_id: 2,
        product_id: 6,
        product_name: 'AuroraCloud AC-200 2-Bay NAS',
        sku: 'CS-CON-880',
        quantity: 1,
        unit_price: 4650000,
        subtotal: 4650000,
      },
      {
        id: 4,
        order_id: 3,
        product_id: 4,
        product_name: 'Lumen Cantilever Task Lamp',
        sku: 'CS-WKS-108',
        quantity: 1,
        unit_price: 1290000,
        subtotal: 1290000,
      },
      {
        id: 5,
        order_id: 3,
        product_id: 5,
        product_name: 'Vektor Sculpt Wireless Mouse',
        sku: 'CS-KBD-092',
        quantity: 1,
        unit_price: 980000,
        subtotal: 980000,
      },
    ],
    counters: {
      users: 0,
      categories: 4,
      products: 8,
      orders: 3,
      order_items: 5,
    },
  };
}

let localState: LocalDatabaseState | null = null;
let localWriteLock: Promise<void> = Promise.resolve();

function loadLocalState(): LocalDatabaseState {
  if (localState) return localState;
  if (!fs.existsSync(LOCAL_DATA_DIR)) {
    fs.mkdirSync(LOCAL_DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(LOCAL_DATA_FILE)) {
    try {
      const raw = fs.readFileSync(LOCAL_DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as LocalDatabaseState;
      parsed.orders = parsed.orders.map((o) => ({
        ...o,
        payment_method: o.payment_method || 'QRIS',
        payment_status:
          o.payment_status ||
          (o.status === 'Pending' ? 'Menunggu Pembayaran' : 'Lunas'),
        payment_reference: o.payment_reference ?? `QRIS-${o.order_code}`,
      }));
      localState = parsed;
      return localState;
    } catch {
      localState = createSeedState();
      fs.writeFileSync(LOCAL_DATA_FILE, JSON.stringify(localState, null, 2));
      return localState;
    }
  }
  localState = createSeedState();
  fs.writeFileSync(LOCAL_DATA_FILE, JSON.stringify(localState, null, 2));
  return localState;
}

function persistLocalState(state: LocalDatabaseState): void {
  localState = state;
  fs.writeFileSync(LOCAL_DATA_FILE, JSON.stringify(state, null, 2));
}

export async function runLocalTransaction<T>(
  fn: (state: LocalDatabaseState) => Promise<T> | T
): Promise<T> {
  let result!: T;
  const next = localWriteLock.then(async () => {
    const current = structuredClone(loadLocalState());
    result = await fn(current);
    persistLocalState(current);
  });
  localWriteLock = next.catch(() => {});
  await next;
  return result;
}

export function readLocalState(): LocalDatabaseState {
  return loadLocalState();
}

async function ensureMysqlSchemaAndSeed(pool: Pool): Promise<void> {
  const conn = await pool.getConnection();
  try {
    await conn.query(`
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
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL UNIQUE,
        slug VARCHAR(120) NOT NULL UNIQUE,
        description VARCHAR(255) DEFAULT '',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB;
    `);

    await conn.query(`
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
    `);

    await conn.query(`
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
    `);

    // Auto-migrate existing MySQL orders table if payment columns do not exist yet
    const [existingCols] = await conn.query<RowDataPacket[]>(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders'`
    );
    const colNames = new Set(existingCols.map((c) => String(c.COLUMN_NAME)));
    if (!colNames.has('payment_method')) {
      await conn.query(
        `ALTER TABLE orders ADD COLUMN payment_method ENUM('QRIS', 'Virtual Account', 'COD') NOT NULL DEFAULT 'QRIS' AFTER total_amount`
      );
    }
    if (!colNames.has('payment_status')) {
      await conn.query(
        `ALTER TABLE orders ADD COLUMN payment_status ENUM('Menunggu Pembayaran', 'Lunas', 'COD') NOT NULL DEFAULT 'Menunggu Pembayaran' AFTER payment_method`
      );
    }
    if (!colNames.has('payment_reference')) {
      await conn.query(
        `ALTER TABLE orders ADD COLUMN payment_reference VARCHAR(100) DEFAULT NULL AFTER payment_status`
      );
    }

    await conn.query(`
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
    `);

    const [catCountRows] = await conn.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS cnt FROM categories'
    );
    if (Number(catCountRows[0]?.cnt || 0) === 0) {
      const seed = createSeedState();
      for (const cat of seed.categories) {
        await conn.execute(
          'INSERT INTO categories (id, name, slug, description) VALUES (?, ?, ?, ?)',
          [cat.id, cat.name, cat.slug, cat.description]
        );
      }
      for (const prod of seed.products) {
        await conn.execute(
          `INSERT INTO products (id, category_id, sku, name, description, price, stock, image_url)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            prod.id,
            prod.category_id,
            prod.sku,
            prod.name,
            prod.description,
            prod.price,
            prod.stock,
            prod.image_url,
          ]
        );
      }
      for (const ord of seed.orders) {
        await conn.execute(
          `INSERT INTO orders (id, order_code, user_id, customer_name, customer_email, shipping_address, total_amount, payment_method, payment_status, payment_reference, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            ord.id,
            ord.order_code,
            ord.user_id,
            ord.customer_name,
            ord.customer_email,
            ord.shipping_address,
            ord.total_amount,
            ord.payment_method,
            ord.payment_status,
            ord.payment_reference,
            ord.status,
          ]
        );
      }
      for (const item of seed.order_items) {
        await conn.execute(
          `INSERT INTO order_items (id, order_id, product_id, product_name, sku, quantity, unit_price, subtotal)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            item.id,
            item.order_id,
            item.product_id,
            item.product_name,
            item.sku,
            item.quantity,
            item.unit_price,
            item.subtotal,
          ]
        );
      }
      console.log('[Database] Initialized MySQL schema and seeded 8 default products.');
    }
  } finally {
    conn.release();
  }
}

/**
 * Initializes the MySQL2 Connection Pool when DB_HOST is configured,
 * auto-creating the database & schema if missing, or smoothly activates
 * the built-in transactional local store for zero-config preview.
 */
export async function initDatabase(): Promise<'mysql' | 'local-store'> {
  const host = process.env.DB_HOST?.trim();
  const user = process.env.DB_USER?.trim();
  const rawDb = process.env.DB_NAME?.trim() || 'cloudstore_db';
  const database = /^[a-zA-Z0-9_]+$/.test(rawDb) ? rawDb : 'cloudstore_db';
  const port = Number(process.env.DB_PORT || 3306);
  const password = process.env.DB_PASSWORD || '';
  const ssl =
    process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined;

  if (host && user) {
    try {
      // Ensure database exists first on fresh local MySQL / RDS servers
      const bootstrapConn = await mysql.createConnection({
        host,
        port,
        user,
        password,
        ssl,
      });
      await bootstrapConn.query(
        `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
      await bootstrapConn.end();

      const pool = mysql.createPool({
        host,
        port,
        user,
        password,
        database,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        ssl,
      });

      await ensureMysqlSchemaAndSeed(pool);
      mysqlPool = pool;
      activeDbMode = 'mysql';
      console.log(`[Database] Connected to MySQL Pool (${host}/${database})`);
      return activeDbMode;
    } catch (err) {
      console.warn(
        '[Database] MySQL connection unavailable, falling back to local transactional store:',
        (err as Error).message
      );
    }
  }

  loadLocalState();
  activeDbMode = 'local-store';
  console.log('[Database] Running with built-in local transactional store (data/cloudstore-local.json)');
  return activeDbMode;
}

export function getDbMode(): 'mysql' | 'local-store' {
  return activeDbMode;
}

export function getMysqlPool(): Pool | null {
  return mysqlPool;
}

export type SqlParam = string | number | boolean | Buffer | Date | null;

export async function mysqlQuery<T extends RowDataPacket[]>(
  sql: string,
  params: SqlParam[] = []
): Promise<T> {
  if (!mysqlPool) throw new Error('MySQL pool is not initialized');
  const [rows] = await mysqlPool.execute<T>(sql, params);
  return rows;
}

export async function mysqlExecute(
  sql: string,
  params: SqlParam[] = []
): Promise<ResultSetHeader> {
  if (!mysqlPool) throw new Error('MySQL pool is not initialized');
  const [result] = await mysqlPool.execute<ResultSetHeader>(sql, params);
  return result;
}

export async function withMysqlTransaction<T>(
  fn: (conn: PoolConnection) => Promise<T>
): Promise<T> {
  if (!mysqlPool) throw new Error('MySQL pool is not initialized');
  const conn = await mysqlPool.getConnection();
  try {
    await conn.beginTransaction();
    const res = await fn(conn);
    await conn.commit();
    return res;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
