# GhuriGo

**Explore Bangladesh, Plan Smart, Travel Within Your Budget.**

GhuriGo is a full-stack Bangladesh domestic travel planning platform featuring a database-driven public travel website, email-verified user accounts, a server-authoritative BDT budget calculation engine, saved trip management, transactional demo booking confirmation, a dynamic CMS with draft/preview/publish workflows, a media library, and a role-based Admin Panel with Super Admin oversight and immutable audit logs.

---

## Core Scope & Demo Disclaimer

- **Domestic Bangladesh Only**: Destinations, inter-city routes, and accommodation catalogs cover domestic travel within Bangladesh in Bangladeshi Taka (`BDT` / `৳`).
- **Excludes Food & Restaurant Costs**: Trip budget calculations intentionally include only **Transport Cost + Hotel Room Cost** so travelers get a clear, predictable baseline.
- **Sample Pricing & Demo Bookings**: All bus, train, airline, and hotel prices are admin-managed sample rates stored in the database. Bookings confirmed through GhuriGo are clearly marked as `DEMO BOOKING CONFIRMED — NOT A REAL RESERVATION`. No external booking APIs or payment gateways are integrated.

---

## Architecture Overview

GhuriGo runs as a unified full-stack TypeScript application (`server.ts` serving the Express REST API under `/api/*`, static uploads under `/uploads/*`, and the React + Vite frontend on port `3000`):

- **Frontend (`/src/client`)**: React 19, TypeScript, Tailwind CSS v4, React Router v7, Recharts, Lucide icons.
- **Backend (`/src/server`)**: Express, Zod schema validation, bcryptjs password hashing, SHA-256 hashed session tokens (`Authorization: Bearer`), Multer magic-byte verified image uploads, Nodemailer (Gmail SMTP) & Resend email dispatch, and in-memory public CMS caching with write invalidation.
- **Database (`/src/server/db`, `/database`, `/prisma`)**:
  - **Primary Database**: MySQL 8.0+ on `127.0.0.1:3306` (WAMP Server compatible) via `mysql2/promise` connection pool.
  - **Schema Files**: `/database/mysql_schema.sql` (direct phpMyAdmin / MySQL CLI import) and `/prisma/schema.prisma` (Prisma ORM schema targeting MySQL).
  - **Cloud Preview Fallback**: When MySQL on port `3306` is unreachable (such as in a remote preview container without a local WAMP server), GhuriGo automatically initializes an identical normalized SQLite database (`./data/ghurigo.sqlite`) using Node 22's built-in `node:sqlite` so every feature remains testable out of the box.

---

## WAMP Server (MySQL:3306) & phpMyAdmin Setup

### 1. Start WAMP Server
1. Launch **WAMP Server** on Windows and verify the tray icon turns **green**.
2. Confirm MySQL is running on port **3306** (`Server: MySQL:3306`).

### 2. Create the Database in phpMyAdmin
1. Open `http://localhost/phpmyadmin` in your browser (default WAMP user: `root`, empty password).
2. Click **New** in the left sidebar and create a database named `ghurigo` with collation `utf8mb4_unicode_ci`.
3. Select the `ghurigo` database, open the **Import** tab, and upload `/database/mysql_schema.sql`.
4. Click **Go** to create all 19 normalized InnoDB tables, foreign keys, and indexes.

*(Alternatively, import from the command line:)*
```bash
mysql -h 127.0.0.1 -P 3306 -u root ghurigo < database/mysql_schema.sql
```

### 3. Configure `.env`
Copy `.env.example` to `.env` and set your WAMP MySQL credentials:

```env
MYSQL_HOST="127.0.0.1"
MYSQL_PORT="3306"
MYSQL_USER="root"
MYSQL_PASSWORD=""
MYSQL_DATABASE="ghurigo"

DATABASE_URL="mysql://root:@127.0.0.1:3306/ghurigo"
AUTH_SECRET="replace-with-a-strong-random-32-char-secret"
APP_URL="http://localhost:3000"
```

### 4. Using Prisma (Optional)
A synchronized Prisma schema is provided at `/prisma/schema.prisma`:
```bash
npx prisma validate
npx prisma db push
```

### 5. Install & Run Locally
```bash
npm install
npm run dev
```
On first boot, GhuriGo automatically connects to MySQL:3306, ensures all tables exist, and seeds 8 Bangladesh destinations (Cox's Bazar, Sajek Valley, Sylhet, Sundarbans, Saint Martin's Island, Bandarban, Sreemangal, Rangamati), sample Bus/Train/Airplane companies and routes, hotels with per-room pricing, CMS pages (`home`, `about`, `contact`), media library entries, navigation links, footer columns, and global site settings.

---

## Email Verification & Password Reset Configuration

GhuriGo supports two email delivery providers for verification codes/links and password reset emails:

### Option A: Gmail SMTP (App Password)
1. Enable **2-Step Verification** on your Google Account.
2. Create an **App Password** at Google Account > Security > App Passwords.
3. Add the following to `.env`:
```env
EMAIL_PROVIDER="smtp"
SMTP_HOST="smtp.gmail.com"
SMTP_PORT="587"
SMTP_USER="your-gmail@gmail.com"
SMTP_PASS="your-16-char-app-password"
EMAIL_FROM="GhuriGo <your-gmail@gmail.com>"
```

### Option B: Resend API
```env
EMAIL_PROVIDER="resend"
RESEND_API_KEY="re_your_api_key"
EMAIL_FROM="GhuriGo <noreply@yourdomain.com>"
```

When neither provider is configured in development, verification and reset payloads are logged to the server console (never exposed to browser storage or unauthenticated endpoints in production mode).

---

## Initial Super Admin Setup

GhuriGo never hardcodes default admin credentials. You can initialize your `SUPER_ADMIN` account in either of two ways:

1. **Interactive First-Run Claim (Recommended)**:
   - Visit `/admin` in your browser before any `SUPER_ADMIN` exists.
   - Complete the one-time **Claim Super Admin** form with your name, email, and strong password (minimum 8 characters).
   - Once claimed, the endpoint locks permanently (`403 Forbidden`) and `/admin` switches to the standard Admin Sign-In form.
2. **Environment Bootstrap**:
   - Set `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, and `SUPER_ADMIN_NAME` in `.env` before first boot.

---

## Role-Based Access Control (RBAC)

| Role | Capabilities |
| :--- | :--- |
| `USER` | Browse public site, register/verify email, plan trips, calculate BDT budgets, save/edit/delete own trips, confirm/cancel own demo bookings, manage own profile & password. |
| `ADMIN` | Access Admin Panel modules granted via granular `admin_permissions` (`MANAGE_USERS`, `MANAGE_TRIPS`, `MANAGE_BOOKINGS`, `MANAGE_DESTINATIONS`, `MANAGE_TRANSPORT`, `MANAGE_HOTELS`, `MANAGE_CMS`, `MANAGE_MEDIA`, `MANAGE_NAVIGATION`, `MANAGE_SETTINGS`, `VIEW_AUDIT_LOGS`). |
| `SUPER_ADMIN` | Full platform control, including promoting/demoting admins, assigning granular permissions, and reviewing immutable audit logs. |

---

## Server-Authoritative Budget Calculation Formula

All trip totals are calculated strictly on the server (`/src/server/services/budget.service.ts`) using active database catalog rates. Client-submitted prices and totals are always ignored.

- `nights = max(1, daysBetween(checkInDate, checkOutDate))`
- `transportUnitCost = oneWayFare × (tripType === 'ROUND_TRIP' ? 2 : 1)`
- `transportTotal = transportUnitCost × travelers`
- `hotelTotal = Σ (roomPricePerNight × roomQuantity × nights)`
- `totalEstimatedCost = transportTotal + hotelTotal`
- `perPersonCost = round(totalEstimatedCost / travelers, 2)`
- `budgetDifference = userBudget - totalEstimatedCost`
  - `budgetDifference >= 0` → `WITHIN_BUDGET`
  - `budgetDifference < 0` → `OVER_BUDGET`
- **Room Capacity Rule**: `Σ (roomMaxOccupancy × roomQuantity) >= travelers` (enforced server-side).

---

## Database Entity-Relationship Overview

```text
users 1──* sessions
users 1──* email_verifications
users 1──* password_resets
users 1──* admin_permissions
users 1──* audit_logs
users 1──* trips 1──* trip_rooms *──1 room_types *──1 hotels *──1 destinations
trips 1──* demo_bookings
trips *──1 transport_options *──1 transport_companies
transport_options *──1 destinations

cms_pages 1──* cms_sections
media_assets (referenced by destinations, hotels, cms_sections, site_settings)
navigation_items
footer_sections
site_settings
contact_messages
```

---

## Running Tests & Verification

```bash
# Run server-side BDT budget calculation unit tests
npm run test:budget

# Type-check entire frontend and backend codebase
npm run lint

# Build production bundle
npm run build
```

---

## Known Limitations

- **Demo Mode Only**: No live airline/railway/bus seat inventory or payment gateway integration.
- **Local File Storage**: Uploaded Media Library assets are stored under `/public/uploads/` with magic-byte MIME validation (JPEG, PNG, WebP up to 5 MB). For multi-instance cloud deployments, swap the upload adapter to S3 or Cloud Storage.
- **Session Storage**: Browser clients keep bearer tokens strictly in React memory (never persisted to `localStorage` or `sessionStorage`), so reloading the browser tab requires signing in again for maximum XSS resistance.
