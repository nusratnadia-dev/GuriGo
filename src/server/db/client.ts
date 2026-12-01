import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import { DatabaseSync } from 'node:sqlite';

export type DbDriver = 'mysql' | 'sqlite-preview';

export interface ExecResult {
  insertId: number;
  affectedRows: number;
}

export interface SqlExecutor {
  query<T = Record<string, any>>(sql: string, params?: any[]): Promise<T[]>;
  queryOne<T = Record<string, any>>(sql: string, params?: any[]): Promise<T | null>;
  execute(sql: string, params?: any[]): Promise<ExecResult>;
}

interface MysqlConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

function resolveMysqlConfig(): MysqlConfig {
  if (process.env.DATABASE_URL && process.env.DATABASE_URL.startsWith('mysql://')) {
    try {
      const parsed = new URL(process.env.DATABASE_URL);
      return {
        host: parsed.hostname || '127.0.0.1',
        port: Number(parsed.port || 3306),
        user: decodeURIComponent(parsed.username || 'root'),
        password: decodeURIComponent(parsed.password || ''),
        database: parsed.pathname.replace(/^\//, '') || 'ghurigo',
      };
    } catch {
      // Fall through to individual MYSQL_* env vars
    }
  }

  return {
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD ?? '',
    database: process.env.MYSQL_DATABASE || 'ghurigo',
  };
}

const SQLITE_SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'USER' CHECK(role IN ('USER','ADMIN','SUPER_ADMIN')),
  permissions_json TEXT NOT NULL DEFAULT '[]',
  email_verified INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','SUSPENDED')),
  phone TEXT NULL,
  home_city TEXT NULL,
  bio TEXT NULL,
  avatar_url TEXT NULL,
  avatar_storage_key TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_verified ON users(email_verified);

CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS verification_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  code_hash TEXT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at TEXT NOT NULL,
  used_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS destinations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  division TEXT NOT NULL,
  short_description TEXT NOT NULL,
  description TEXT NOT NULL,
  location_info TEXT NOT NULL,
  image_url TEXT NOT NULL,
  gallery_json TEXT NOT NULL DEFAULT '[]',
  is_featured INTEGER NOT NULL DEFAULT 0,
  is_popular INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK(status IN ('DRAFT','PUBLISHED','ARCHIVED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_dest_slug ON destinations(slug);
CREATE INDEX IF NOT EXISTS idx_dest_status ON destinations(status);

CREATE TABLE IF NOT EXISTS transport_companies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('BUS','TRAIN','AIRPLANE')),
  logo_url TEXT NULL,
  description TEXT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS transport_options (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES transport_companies(id) ON DELETE RESTRICT,
  source_city TEXT NOT NULL,
  destination_id INTEGER NOT NULL REFERENCES destinations(id) ON DELETE RESTRICT,
  category TEXT NOT NULL CHECK(category IN ('BUS','TRAIN','AIRPLANE')),
  route_name TEXT NOT NULL,
  estimated_price REAL NOT NULL,
  duration_text TEXT NOT NULL,
  description TEXT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_transport_route ON transport_options(source_city, destination_id);

CREATE TABLE IF NOT EXISTS hotels (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  destination_id INTEGER NOT NULL REFERENCES destinations(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  location_info TEXT NOT NULL,
  description TEXT NOT NULL,
  image_url TEXT NOT NULL,
  rating_label TEXT NOT NULL DEFAULT '4-Star Sample',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_hotels_dest ON hotels(destination_id);

CREATE TABLE IF NOT EXISTS room_types (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hotel_id INTEGER NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  beds_per_room INTEGER NOT NULL DEFAULT 2,
  max_guests INTEGER NOT NULL DEFAULT 2,
  price_per_night REAL NOT NULL,
  description TEXT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_rooms_hotel ON room_types(hotel_id);

CREATE TABLE IF NOT EXISTS trips (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_location TEXT NOT NULL,
  destination_id INTEGER NOT NULL REFERENCES destinations(id) ON DELETE RESTRICT,
  departure_date TEXT NOT NULL,
  return_date TEXT NULL,
  trip_type TEXT NOT NULL DEFAULT 'ROUND_TRIP' CHECK(trip_type IN ('ONE_WAY','ROUND_TRIP')),
  travelers INTEGER NOT NULL DEFAULT 1,
  nights INTEGER NOT NULL DEFAULT 1,
  transport_option_id INTEGER NULL REFERENCES transport_options(id) ON DELETE SET NULL,
  hotel_id INTEGER NULL REFERENCES hotels(id) ON DELETE SET NULL,
  room_type_id INTEGER NULL REFERENCES room_types(id) ON DELETE SET NULL,
  num_rooms INTEGER NOT NULL DEFAULT 1,
  transport_cost REAL NOT NULL DEFAULT 0,
  hotel_cost REAL NOT NULL DEFAULT 0,
  total_budget REAL NOT NULL DEFAULT 0,
  cost_per_person REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'SAVED' CHECK(status IN ('DRAFT','SAVED','BOOKED')),
  notes TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_trips_user ON trips(user_id);
CREATE INDEX IF NOT EXISTS idx_trips_dest ON trips(destination_id);

CREATE TABLE IF NOT EXISTS demo_bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_ref TEXT NOT NULL UNIQUE,
  trip_id INTEGER NULL REFERENCES trips(id) ON DELETE SET NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_location TEXT NOT NULL,
  destination_id INTEGER NOT NULL,
  destination_name TEXT NOT NULL,
  departure_date TEXT NOT NULL,
  return_date TEXT NULL,
  trip_type TEXT NOT NULL CHECK(trip_type IN ('ONE_WAY','ROUND_TRIP')),
  travelers INTEGER NOT NULL,
  nights INTEGER NOT NULL,
  transport_summary TEXT NOT NULL,
  hotel_summary TEXT NOT NULL,
  room_summary TEXT NOT NULL,
  num_rooms INTEGER NOT NULL,
  transport_cost REAL NOT NULL,
  hotel_cost REAL NOT NULL,
  total_cost REAL NOT NULL,
  cost_per_person REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT' CHECK(status IN ('PENDING_PAYMENT','CONFIRMED','FAILED','CANCELLED','EXPIRED')),
  payment_status TEXT NOT NULL DEFAULT 'PENDING' CHECK(payment_status IN ('PENDING','PROCESSING','PAID','FAILED','CANCELLED','EXPIRED','REFUNDED')),
  payment_method TEXT NULL CHECK(payment_method IS NULL OR payment_method IN ('BKASH','NAGAD','CARD')),
  paid_amount REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'BDT',
  confirmed_at TEXT NULL,
  cancelled_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_bookings_user ON demo_bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_ref ON demo_bookings(booking_ref);
CREATE INDEX IF NOT EXISTS idx_bookings_payment_status ON demo_bookings(payment_status);

CREATE TABLE IF NOT EXISTS user_profile_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  storage_key TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  image_data BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_profile_img_key ON user_profile_images(storage_key);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL REFERENCES demo_bookings(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tran_id TEXT NOT NULL UNIQUE,
  payment_method TEXT NOT NULL CHECK(payment_method IN ('BKASH','NAGAD','CARD')),
  gateway_provider TEXT NOT NULL CHECK(gateway_provider IN ('SSLCOMMERZ','BKASH_DIRECT','NAGAD_DIRECT')),
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'BDT',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','PROCESSING','PAID','FAILED','CANCELLED','EXPIRED','REFUNDED')),
  gateway_session_key TEXT NULL,
  gateway_val_id TEXT NULL,
  gateway_tran_id TEXT NULL,
  card_type TEXT NULL,
  card_issuer TEXT NULL,
  bank_tran_id TEXT NULL,
  failure_reason TEXT NULL,
  raw_callback_json TEXT NULL,
  verified_at TEXT NULL,
  expires_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_pay_booking ON payment_transactions(booking_id);
CREATE INDEX IF NOT EXISTS idx_pay_user ON payment_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_pay_status ON payment_transactions(status);
CREATE INDEX IF NOT EXISTS idx_pay_gateway_tran ON payment_transactions(gateway_tran_id);

CREATE TABLE IF NOT EXISTS cms_pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  meta_title TEXT NULL,
  meta_description TEXT NULL,
  status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK(status IN ('DRAFT','PUBLISHED','UNPUBLISHED')),
  published_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS cms_sections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  page_id INTEGER NOT NULL REFERENCES cms_pages(id) ON DELETE CASCADE,
  section_key TEXT NOT NULL,
  section_type TEXT NOT NULL,
  title TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_visible INTEGER NOT NULL DEFAULT 1,
  draft_content_json TEXT NOT NULL,
  published_content_json TEXT NULL,
  status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK(status IN ('DRAFT','PUBLISHED','UNPUBLISHED')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_cms_sections_page ON cms_sections(page_id, sort_order);

CREATE TABLE IF NOT EXISTS cms_media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  alt_text TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  uploaded_by INTEGER NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS navigation_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT NOT NULL,
  url TEXT NOT NULL,
  parent_id INTEGER NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS footer_settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  description TEXT NOT NULL,
  links_json TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  contact_address TEXT NOT NULL,
  social_json TEXT NOT NULL,
  copyright_text TEXT NOT NULL,
  is_visible INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS website_settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  logo_url TEXT NULL,
  favicon_url TEXT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  social_json TEXT NOT NULL,
  default_meta_title TEXT NOT NULL,
  default_meta_description TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_user_id INTEGER NULL,
  admin_email TEXT NOT NULL,
  action_type TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NULL,
  metadata_json TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action_type);

CREATE TABLE IF NOT EXISTS email_gateway_settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL DEFAULT 'GMAIL_SMTP' CHECK(provider IN ('GMAIL_SMTP','CUSTOM_SMTP','SMTP_COMPATIBLE','BREVO_API')),
  is_enabled INTEGER NOT NULL DEFAULT 0,
  smtp_host TEXT NOT NULL DEFAULT 'smtp.gmail.com',
  smtp_port INTEGER NOT NULL DEFAULT 587,
  smtp_username TEXT NULL,
  smtp_password_encrypted TEXT NULL,
  encryption_method TEXT NOT NULL DEFAULT 'STARTTLS' CHECK(encryption_method IN ('NONE','STARTTLS','TLS_SSL')),
  sender_email TEXT NOT NULL DEFAULT 'noreply@ghurigo.local',
  sender_name TEXT NOT NULL DEFAULT 'GhuriGo',
  reply_to_email TEXT NULL,
  verification_enabled INTEGER NOT NULL DEFAULT 0,
  verification_code_expiry_minutes INTEGER NOT NULL DEFAULT 15,
  resend_cooldown_seconds INTEGER NOT NULL DEFAULT 60,
  max_verification_attempts INTEGER NOT NULL DEFAULT 5,
  test_email_address TEXT NULL,
  last_test_status TEXT NULL CHECK(last_test_status IN ('SUCCESS','FAILED')),
  last_test_message TEXT NULL,
  last_tested_at TEXT NULL,
  updated_by_email TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;

class DatabaseManager implements SqlExecutor {
  public driver: DbDriver = 'sqlite-preview';
  private mysqlPool: mysql.Pool | null = null;
  private sqliteDb: DatabaseSync | null = null;
  private initialized = false;
  private initPromise: Promise<void> | null = null;

  async init(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const cfg = resolveMysqlConfig();
      try {
        // Attempt direct connection to WAMP MySQL on port 3306
        const bootstrapConn = await mysql.createConnection({
          host: cfg.host,
          port: cfg.port,
          user: cfg.user,
          password: cfg.password,
          connectTimeout: 2500,
          multipleStatements: true,
        });

        await bootstrapConn.query(
          `CREATE DATABASE IF NOT EXISTS \`${cfg.database.replace(/[^a-zA-Z0-9_]/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
        );
        await bootstrapConn.end();

        this.mysqlPool = mysql.createPool({
          host: cfg.host,
          port: cfg.port,
          user: cfg.user,
          password: cfg.password,
          database: cfg.database,
          timezone: 'Z',
          waitForConnections: true,
          connectionLimit: 10,
          connectTimeout: 4000,
          multipleStatements: true,
        });

        // Apply MySQL schema idempotently
        const schemaPath = path.resolve(process.cwd(), 'database', 'mysql_schema.sql');
        if (fs.existsSync(schemaPath)) {
          const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
          const statements = schemaSql
            .split(';')
            .map((s) =>
              s
                .split(/\r?\n/)
                .filter((line) => !line.trim().startsWith('--'))
                .join('\n')
                .trim()
            )
            .filter((s) => s.length > 0);
          for (const stmt of statements) {
            if (/^CREATE DATABASE/i.test(stmt) || /^USE /i.test(stmt)) continue;
            await this.mysqlPool.query(stmt);
          }
        }

        // Safe non-destructive column migrations for pre-existing MySQL tables
        await this.ensureMysqlColumns();

        this.driver = 'mysql';
        this.initialized = true;
        console.log(`[GhuriGo DB] Connected to MySQL server at ${cfg.host}:${cfg.port}/${cfg.database}`);
        return;
      } catch (err: any) {
        console.warn(`[GhuriGo DB] MySQL initialization warning (${cfg.host}:${cfg.port}/${cfg.database}):`, err?.message || err);
        // MySQL:3306 is not reachable in this cloud preview environment;
        // fall back cleanly to embedded relational SQLite with identical schema.
        const dataDir = path.resolve(process.cwd(), 'data');
        fs.mkdirSync(dataDir, { recursive: true });
        const dbPath = path.join(dataDir, 'ghurigo.sqlite');
        this.sqliteDb = new DatabaseSync(dbPath);
        this.sqliteDb.exec(SQLITE_SCHEMA_SQL);
        this.ensureSqliteColumns();
        this.driver = 'sqlite-preview';
        this.initialized = true;
        console.log(
          `[GhuriGo DB] MySQL (${cfg.host}:${cfg.port}) unreachable in current runtime; using persistent local SQLite store (${dbPath}). When running locally with WAMP MySQL:3306, GhuriGo connects directly to MySQL.`
        );
      }
    })();

    return this.initPromise;
  }

  private async ensureMysqlColumns(): Promise<void> {
    if (!this.mysqlPool) return;
    const cols = [
      { table: 'verification_tokens', col: 'code_hash', def: 'VARCHAR(128) NULL AFTER token_hash' },
      { table: 'verification_tokens', col: 'attempts', def: 'INT NOT NULL DEFAULT 0 AFTER code_hash' },
      { table: 'verification_tokens', col: 'max_attempts', def: 'INT NOT NULL DEFAULT 5 AFTER attempts' },
      { table: 'users', col: 'avatar_url', def: 'VARCHAR(512) NULL AFTER bio' },
      { table: 'users', col: 'avatar_storage_key', def: 'VARCHAR(255) NULL AFTER avatar_url' },
      {
        table: 'demo_bookings',
        col: 'payment_status',
        def: "ENUM('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED', 'REFUNDED') NOT NULL DEFAULT 'PENDING' AFTER status",
      },
      {
        table: 'demo_bookings',
        col: 'payment_method',
        def: "ENUM('BKASH', 'NAGAD', 'CARD') NULL AFTER payment_status",
      },
      {
        table: 'demo_bookings',
        col: 'paid_amount',
        def: 'DECIMAL(12, 2) NOT NULL DEFAULT 0.00 AFTER payment_method',
      },
      {
        table: 'demo_bookings',
        col: 'currency',
        def: "VARCHAR(10) NOT NULL DEFAULT 'BDT' AFTER paid_amount",
      },
      {
        table: 'demo_bookings',
        col: 'confirmed_at',
        def: 'DATETIME NULL AFTER currency',
      },
      {
        table: 'demo_bookings',
        col: 'cancelled_at',
        def: 'DATETIME NULL AFTER confirmed_at',
      },
    ];
    for (const c of cols) {
      const [rows] = await this.mysqlPool.query<any[]>(
        `SELECT COUNT(*) AS cnt FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
        [c.table, c.col]
      );
      if (!rows[0]?.cnt) {
        await this.mysqlPool.query(`ALTER TABLE \`${c.table}\` ADD COLUMN \`${c.col}\` ${c.def}`);
      }
    }

    const [bookingStatusColRows] = await this.mysqlPool.query<any[]>(
      `SELECT COLUMN_TYPE AS columnType FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'demo_bookings' AND COLUMN_NAME = 'status'`
    );
    const bookingStatusType = String(bookingStatusColRows[0]?.columnType || '');
    if (bookingStatusType && !bookingStatusType.includes('PENDING_PAYMENT')) {
      await this.mysqlPool.query(
        `ALTER TABLE \`demo_bookings\` MODIFY COLUMN \`status\` ENUM('PENDING_PAYMENT', 'CONFIRMED', 'FAILED', 'CANCELLED', 'EXPIRED') NOT NULL DEFAULT 'PENDING_PAYMENT'`
      );
    }

    const [providerColRows] = await this.mysqlPool.query<any[]>(
      `SELECT COLUMN_TYPE AS columnType FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'email_gateway_settings' AND COLUMN_NAME = 'provider'`
    );
    const providerType = String(providerColRows[0]?.columnType || '');
    if (providerType && !providerType.includes('BREVO_API')) {
      await this.mysqlPool.query(
        `ALTER TABLE \`email_gateway_settings\` MODIFY COLUMN \`provider\` ENUM('GMAIL_SMTP', 'CUSTOM_SMTP', 'SMTP_COMPATIBLE', 'BREVO_API') NOT NULL DEFAULT 'GMAIL_SMTP'`
      );
    }
  }

  private ensureSqliteColumns(): void {
    if (!this.sqliteDb) return;
    const rows = this.sqliteDb.prepare(`PRAGMA table_info(verification_tokens)`).all() as Array<{ name: string }>;
    const names = new Set(rows.map((r) => r.name));
    if (!names.has('code_hash')) {
      this.sqliteDb.exec('ALTER TABLE verification_tokens ADD COLUMN code_hash TEXT NULL');
    }
    if (!names.has('attempts')) {
      this.sqliteDb.exec('ALTER TABLE verification_tokens ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0');
    }
    if (!names.has('max_attempts')) {
      this.sqliteDb.exec('ALTER TABLE verification_tokens ADD COLUMN max_attempts INTEGER NOT NULL DEFAULT 5');
    }

    const userCols = this.sqliteDb.prepare(`PRAGMA table_info(users)`).all() as Array<{ name: string }>;
    const userColNames = new Set(userCols.map((r) => r.name));
    if (!userColNames.has('avatar_url')) {
      this.sqliteDb.exec('ALTER TABLE users ADD COLUMN avatar_url TEXT NULL');
    }
    if (!userColNames.has('avatar_storage_key')) {
      this.sqliteDb.exec('ALTER TABLE users ADD COLUMN avatar_storage_key TEXT NULL');
    }

    const bookingSchemaRow = this.sqliteDb
      .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'demo_bookings'`)
      .get() as { sql?: string } | undefined;
    if (bookingSchemaRow?.sql && !bookingSchemaRow.sql.includes('PENDING_PAYMENT')) {
      this.sqliteDb.exec('BEGIN');
      try {
        this.sqliteDb.exec(`
          CREATE TABLE demo_bookings_next (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            booking_ref TEXT NOT NULL UNIQUE,
            trip_id INTEGER NULL REFERENCES trips(id) ON DELETE SET NULL,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            source_location TEXT NOT NULL,
            destination_id INTEGER NOT NULL,
            destination_name TEXT NOT NULL,
            departure_date TEXT NOT NULL,
            return_date TEXT NULL,
            trip_type TEXT NOT NULL CHECK(trip_type IN ('ONE_WAY','ROUND_TRIP')),
            travelers INTEGER NOT NULL,
            nights INTEGER NOT NULL,
            transport_summary TEXT NOT NULL,
            hotel_summary TEXT NOT NULL,
            room_summary TEXT NOT NULL,
            num_rooms INTEGER NOT NULL,
            transport_cost REAL NOT NULL,
            hotel_cost REAL NOT NULL,
            total_cost REAL NOT NULL,
            cost_per_person REAL NOT NULL,
            status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT' CHECK(status IN ('PENDING_PAYMENT','CONFIRMED','FAILED','CANCELLED','EXPIRED')),
            payment_status TEXT NOT NULL DEFAULT 'PENDING' CHECK(payment_status IN ('PENDING','PROCESSING','PAID','FAILED','CANCELLED','EXPIRED','REFUNDED')),
            payment_method TEXT NULL CHECK(payment_method IS NULL OR payment_method IN ('BKASH','NAGAD','CARD')),
            paid_amount REAL NOT NULL DEFAULT 0,
            currency TEXT NOT NULL DEFAULT 'BDT',
            confirmed_at TEXT NULL,
            cancelled_at TEXT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          );
          INSERT INTO demo_bookings_next (
            id, booking_ref, trip_id, user_id, source_location, destination_id, destination_name,
            departure_date, return_date, trip_type, travelers, nights,
            transport_summary, hotel_summary, room_summary, num_rooms,
            transport_cost, hotel_cost, total_cost, cost_per_person, status,
            payment_status, paid_amount, currency, created_at
          )
          SELECT
            id, booking_ref, trip_id, user_id, source_location, destination_id, destination_name,
            departure_date, return_date, trip_type, travelers, nights,
            transport_summary, hotel_summary, room_summary, num_rooms,
            transport_cost, hotel_cost, total_cost, cost_per_person, status,
            'PENDING', 0, 'BDT', created_at
          FROM demo_bookings;
          DROP TABLE demo_bookings;
          ALTER TABLE demo_bookings_next RENAME TO demo_bookings;
          CREATE INDEX IF NOT EXISTS idx_bookings_user ON demo_bookings(user_id);
          CREATE INDEX IF NOT EXISTS idx_bookings_ref ON demo_bookings(booking_ref);
          CREATE INDEX IF NOT EXISTS idx_bookings_payment_status ON demo_bookings(payment_status);
        `);
        this.sqliteDb.exec('COMMIT');
      } catch (err) {
        this.sqliteDb.exec('ROLLBACK');
        throw err;
      }
    }

    const gatewaySchemaRow = this.sqliteDb
      .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'email_gateway_settings'`)
      .get() as { sql?: string } | undefined;
    if (gatewaySchemaRow?.sql && !gatewaySchemaRow.sql.includes('BREVO_API')) {
      this.sqliteDb.exec('BEGIN');
      try {
        this.sqliteDb.exec(`
          CREATE TABLE email_gateway_settings_next (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            provider TEXT NOT NULL DEFAULT 'GMAIL_SMTP' CHECK(provider IN ('GMAIL_SMTP','CUSTOM_SMTP','SMTP_COMPATIBLE','BREVO_API')),
            is_enabled INTEGER NOT NULL DEFAULT 0,
            smtp_host TEXT NOT NULL DEFAULT 'smtp.gmail.com',
            smtp_port INTEGER NOT NULL DEFAULT 587,
            smtp_username TEXT NULL,
            smtp_password_encrypted TEXT NULL,
            encryption_method TEXT NOT NULL DEFAULT 'STARTTLS' CHECK(encryption_method IN ('NONE','STARTTLS','TLS_SSL')),
            sender_email TEXT NOT NULL DEFAULT 'noreply@ghurigo.local',
            sender_name TEXT NOT NULL DEFAULT 'GhuriGo',
            reply_to_email TEXT NULL,
            verification_enabled INTEGER NOT NULL DEFAULT 0,
            verification_code_expiry_minutes INTEGER NOT NULL DEFAULT 15,
            resend_cooldown_seconds INTEGER NOT NULL DEFAULT 60,
            max_verification_attempts INTEGER NOT NULL DEFAULT 5,
            test_email_address TEXT NULL,
            last_test_status TEXT NULL CHECK(last_test_status IN ('SUCCESS','FAILED')),
            last_test_message TEXT NULL,
            last_tested_at TEXT NULL,
            updated_by_email TEXT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
          );
          INSERT INTO email_gateway_settings_next SELECT * FROM email_gateway_settings;
          DROP TABLE email_gateway_settings;
          ALTER TABLE email_gateway_settings_next RENAME TO email_gateway_settings;
        `);
        this.sqliteDb.exec('COMMIT');
      } catch (err) {
        this.sqliteDb.exec('ROLLBACK');
        throw err;
      }
    }
  }

  private normalizeSqliteParams(params: any[]): any[] {
    return params.map((p) => {
      if (typeof p === 'boolean') return p ? 1 : 0;
      if (p === undefined) return null;
      return p;
    });
  }

  async query<T = Record<string, any>>(sql: string, params: any[] = []): Promise<T[]> {
    await this.init();
    if (this.driver === 'mysql' && this.mysqlPool) {
      const [rows] = await this.mysqlPool.execute(sql, params);
      return rows as T[];
    }
    const stmt = this.sqliteDb!.prepare(sql);
    return stmt.all(...this.normalizeSqliteParams(params)) as T[];
  }

  async queryOne<T = Record<string, any>>(sql: string, params: any[] = []): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  async execute(sql: string, params: any[] = []): Promise<ExecResult> {
    await this.init();
    if (this.driver === 'mysql' && this.mysqlPool) {
      const [res] = await this.mysqlPool.execute(sql, params);
      const header = res as mysql.ResultSetHeader;
      return {
        insertId: Number(header.insertId || 0),
        affectedRows: Number(header.affectedRows || 0),
      };
    }
    const stmt = this.sqliteDb!.prepare(sql);
    const info = stmt.run(...this.normalizeSqliteParams(params));
    return {
      insertId: Number(info.lastInsertRowid || 0),
      affectedRows: Number(info.changes || 0),
    };
  }

  async transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
    await this.init();
    if (this.driver === 'mysql' && this.mysqlPool) {
      const conn = await this.mysqlPool.getConnection();
      try {
        await conn.beginTransaction();
        const tx: SqlExecutor = {
          async query<R = Record<string, any>>(sql: string, params: any[] = []): Promise<R[]> {
            const [rows] = await conn.execute(sql, params);
            return rows as R[];
          },
          async queryOne<R = Record<string, any>>(sql: string, params: any[] = []): Promise<R | null> {
            const [rows] = await conn.execute(sql, params);
            const arr = rows as R[];
            return arr.length > 0 ? arr[0] : null;
          },
          async execute(sql: string, params: any[] = []): Promise<ExecResult> {
            const [res] = await conn.execute(sql, params);
            const header = res as mysql.ResultSetHeader;
            return {
              insertId: Number(header.insertId || 0),
              affectedRows: Number(header.affectedRows || 0),
            };
          },
        };
        const result = await fn(tx);
        await conn.commit();
        return result;
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    }

    // SQLite transaction
    this.sqliteDb!.exec('BEGIN');
    try {
      const tx: SqlExecutor = {
        query: (sql, params = []) => this.query(sql, params),
        queryOne: (sql, params = []) => this.queryOne(sql, params),
        execute: (sql, params = []) => this.execute(sql, params),
      };
      const result = await fn(tx);
      this.sqliteDb!.exec('COMMIT');
      return result;
    } catch (err) {
      this.sqliteDb!.exec('ROLLBACK');
      throw err;
    }
  }
}

export const db = new DatabaseManager();
