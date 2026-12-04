# BookMarked

**Books worth coming back to.**

A full-stack bookstore for paperbacks, hardcovers and e-books, with a flip-book reader, a personal library that tracks
every book you own (bought here or not), and a Book Finder that shows every *legal* way to read a book.

[![CI](https://github.com/Hemant-Mhalsekar/BookMarked/actions/workflows/ci.yml/badge.svg)](https://github.com/Hemant-Mhalsekar/BookMarked/actions/workflows/ci.yml)

| | |
| --- | --- |
| **Live site** | https://bookmarked-bookstore.vercel.app |
| **API docs (Swagger)** | https://bookmarked-api.onrender.com/swagger-ui |
| **Payments** | Razorpay **test mode**: use [Razorpay's test cards](https://razorpay.com/docs/payments/payments/test-card-details/), no real money moves |

> The API runs on Render's free plan. If it has been idle, the first request can take about a minute while it wakes up.

### Try the demo

No sign-up needed: on the [login page](https://bookmarked-bookstore.vercel.app/login), pick **Demo reader** (shop,
read, fill the shelves) or **Demo admin** (a read-only look at the admin panel). They're shared accounts, so the server
refuses any change to their password, email or profile, never locks them, hides other visitors' devices, and clears
demo orders every evening. The demo admin sees no customer data.

In the app, **Bookmarks** is the wishlist, **Your Stack** is the cart and **My Library** is your shelves and e-books.

![The home page](docs/screenshots/home.png)

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/my-library.png" alt="My Library shelves"><br><sub><b>My Library</b>: shelves for every book you own or want</sub></td>
    <td width="50%"><img src="docs/screenshots/reader.png" alt="The flip-book e-book reader"><br><sub><b>The reader</b>: a two-page spread you turn like paper</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/book-finder.png" alt="Book Finder"><br><sub><b>Book Finder</b>: every legal way to read a book</sub></td>
    <td><img src="docs/screenshots/book.png" alt="A book page"><br><sub><b>A book page</b>: formats, price, free sample</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/admin-series.png" alt="Admin: series editor"><br><sub><b>Admin</b>: series and reading orders</sub></td>
    <td><img src="docs/screenshots/demo-login.png" alt="Login with demo accounts"><br><sub><b>Try the demo</b> from the login page</sub></td>
  </tr>
</table>

<p align="center"><img src="docs/screenshots/home-phone.png" alt="The home page on a phone" width="300"><br><sub>Designed for phones too</sub></p>

<sub>Screenshots use sample data.</sub>

---

## What it does

### Shopping
- Search with filters, sort and pagination kept in the URL; search-as-you-type; full-text relevance on MySQL
- Every book has paperback, hardcover and e-book formats, each with its own ISBN, price and stock
- **Your Stack** with live prices, stock limits and "price changed" flags; guests' Stacks merge in at login
- **Checkout** with Razorpay (signature-checked, webhook-confirmed) or Cash on Delivery, a 15-minute stock hold,
  and an `Idempotency-Key` so a double-click never makes two orders
- Order tracking, partial cancellation with automatic refunds, 7-day returns, PDF invoices, in-app and email notifications
- Verified-purchase reviews with helpful votes, reports and moderation
- **Series** with reading orders ("Book 2 of 5", *Read next*)

### E-books
- PDF and CBZ comics up to 200 MB, checked on upload, with an automatic free sample
- A **flip-book reader**: two-page spreads, 3D page curl, paper textures, night mode, bookmarks, full screen, and your
  place synced across devices
- Reading opens through a 5-minute signed link; downloads are limited, single-use and **watermarked with the buyer's
  name** on every page
- Eight public-domain classics (Austen, Carroll, Chesterton, Melville, Shakespeare) ship ready to read

### My Library and Discover
- Track any book: scan its **barcode**, **photograph its cover** (the text is read on your device and nothing is uploaded),
  search Open Library, or **type it in** by hand
- Shelves by status and copy owned, progress, ratings, notes and a yearly reading goal; books you buy appear automatically
- **Picked for you**: suggestions from what you bought, loved and are reading, including the next book in a series
- **Book Finder**: our shop, free public-domain copies (Project Gutenberg, Internet Archive, with a note on whether
  the book is public domain in India), free library loans (Open Library) and official store prices (Google Play),
  each with a "last checked" time

### Running the store (admin)
- Books, formats, categories, series, banners and covers (found on Open Library by title)
- Orders: pack → ship → deliver, cancellations, returns, refunds with retry
- Inventory with a ledger of every stock change, low-stock alerts
- Staff invites with roles and permissions, customer profiles, and an append-only audit log of every admin action

---

## Architecture

```mermaid
flowchart LR
    B[Browser<br/>React SPA] -->|/api/* rewrite| V[Vercel]
    V --> API[Render<br/>Spring Boot 4]
    B -. large uploads,<br/>signed file links .-> API
    API --> DB[(TiDB Cloud<br/>MySQL-compatible)]
    API --> R2[(Cloudflare R2<br/>private bucket)]
    API --> M[Brevo SMTP]
    API <--> RZ[Razorpay<br/>test mode]
    API --> EXT[Open Library · Gutendex<br/>Google Books]
```

The site calls the API through a Vercel rewrite, so the refresh cookie stays first-party (`SameSite=Strict`).
Big uploads and e-book streams go straight to Render with a bearer token or a signed link, never the cookie.

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | React 19, Vite 6, Tailwind CSS, Redux Toolkit + RTK Query, React Router 7 |
| Reader & scanning | pdf.js, StPageFlip, fflate (CBZ), Tesseract.js (cover text), ZXing WebAssembly (barcodes) |
| Backend | Spring Boot 4 (Java 21), Spring Security 7, Spring Data JPA (Hibernate 7), Jackson 3, Bean Validation |
| Data | MySQL 8 / TiDB Cloud with Flyway migrations, Caffeine caches |
| Auth | JWT access tokens + rotating refresh tokens in httpOnly cookies, BCrypt, Bucket4j rate limits |
| Files & email | Cloudflare R2 (S3 API), Apache PDFBox, Spring Mail + Thymeleaf |
| Testing | JUnit, Testcontainers 2 (MySQL and TiDB), MockMvc, Vitest, Testing Library |
| Delivery | Docker, GitHub Actions, Render (deploys only after CI passes), Vercel, Dependabot |

## Engineering highlights

- **No overselling.** Stock is taken with one `UPDATE … WHERE stock >= qty`; a test races six buyers for the last copy.
- **Payments that can't double-count.** Razorpay signatures are verified on the server, amounts must match to the
  paisa, the webhook is deduplicated by event id, and verify and webhook confirm an order exactly once in any order.
  Cancellations lock the order row, and a test fires four at once and checks for a single refund.
- **Sessions you can really end.** Refresh tokens rotate with reuse detection; blocking someone or "sign out
  everywhere" takes effect on the next request, not when the access token expires.
- **Private files.** E-books live in a private bucket behind HMAC-signed links; downloads are counted atomically and
  watermarked per buyer.
- **Honest client IPs.** The server trusts Cloudflare's header rather than a client-supplied `X-Forwarded-For`, so rate
  limits and the audit log can't be fooled (staff can check it on the admin dashboard).
- **Runs on TiDB too.** A separate migration set and a CI test against a real TiDB container. TiDB ignores `CHECK`
  constraints, so every such rule is also enforced in the app, and tested there.
- **Nothing invented.** External catalogues are cached and credited; if a source is down the page says so rather
  than guessing, and the Book Finder lists only legal sources.

---

## Running locally

**You need:** Docker Desktop, Java 21, Node 20+ and Maven (IntelliJ IDEA bundles Maven).

### Everything in Docker

```bash
cp .env.example .env      # optional: admin login, Razorpay test keys
docker compose up --build
```

| What | URL |
| --- | --- |
| App | http://localhost:3000 |
| API + Swagger UI | http://localhost:8080/swagger-ui |
| Email inbox (Mailpit) | http://localhost:8025 |

A Super Admin is created on first start (`admin@bookmarked.local` / `Admin@12345` unless you change it in `.env`), and
16 sample books are added to an empty database.

### Day-to-day development

```bash
docker compose up -d mysql mailpit                 # database + email catcher

cd bookmarked-api && mvn spring-boot:run           # API on :8080

cd bookmarked-web && npm install && npm run dev    # web on :5173, proxies /api to :8080
```

Set `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` for the API to create the first admin, and `SEED_CLASSICS=true` to
load the eight bundled classics.

### Tests

```bash
cd bookmarked-api && mvn verify    # unit + Testcontainers integration tests (Docker must be running)
cd bookmarked-web && npm test      # Vitest
```

## Configuration

Everything comes from environment variables; [`.env.example`](.env.example) lists the common ones. Business rules such as the
delivery fee, reservation time and return window live under `app.business` in
[`application.yml`](bookmarked-api/src/main/resources/application.yml). Secrets never go in the repo.

| Variable | What it turns on |
| --- | --- |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Online payments (test mode); without them only Cash on Delivery works |
| `GOOGLE_BOOKS_API_KEY` | Google Books as a second catalogue, and store prices in the Book Finder |
| `STORAGE_TYPE=s3` + R2 keys | E-books in Cloudflare R2 instead of a local folder |
| `SEED_DEMO_CATALOG`, `SEED_CLASSICS` | Sample books / the bundled classics |
| `CLIENT_IP_CLOUDFLARE`, `CLIENT_IP_TRUSTED_HOPS` | How the caller's IP is worked out behind proxies |
| `SEED_DEMO_ACCOUNTS` | The shared demo reader and read-only demo admin (on in production) |
| `VITE_TEST_MODE=false` (web) | Hides the "test mode" banner and the demo buttons, for a real shop |

## Deploying

All of these have free tiers. Keep every secret in the providers' dashboards.

1. **Database: TiDB Cloud Starter.** Create a cluster, then in its SQL editor run
   `CREATE DATABASE bookmarked CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;`. The JDBC URL is
   `jdbc:mysql://HOST:4000/bookmarked?sslMode=VERIFY_IDENTITY&serverTimezone=UTC`. Flyway creates the tables on
   first start. (With a regular MySQL server, use the `prod` profile alone and `sslMode=REQUIRED`.)
2. **Files: Cloudflare R2.** A private bucket and an API token with Object Read & Write on it.
3. **Email: Brevo.** A verified sender and an SMTP key. Port 2525 is used because Render's free plan blocks the usual ones.
4. **API: Render.** *New → Blueprint* and pick this repo; [`render.yaml`](render.yaml) generates the JWT secret and
   asks for the rest. It deploys `main` only after CI passes, and refuses to start in production with a development
   JWT secret, insecure cookies or a non-HTTPS frontend.
5. **Web: Vercel.** Import the repo with *Root Directory* `bookmarked-web` and set
   `VITE_DIRECT_API_URL=https://<your-service>.onrender.com/api`. The `/api` rewrite is in
   [`vercel.json`](bookmarked-web/vercel.json).
6. **Razorpay (test mode).** Add the webhook `https://<your-service>.onrender.com/api/webhooks/razorpay` for
   `payment.captured`, `order.paid`, `payment.failed` and `refund.processed`.
7. Log in with the Super Admin you configured and change its password under *Account → Security*.

A GitHub Actions job pings the API every 14 minutes during Indian daytime so visitors rarely meet a sleeping server.

## Project layout

```
bookmarked/
├─ bookmarked-api/                 Spring Boot REST API
│  └─ src/main/java/com/bookmarked/
│     ├─ auth, account, user, useradmin    sign-in, sessions, profiles, staff and customers
│     ├─ catalog, series, home, banner     books, formats, categories, series, home page
│     ├─ cart, bookmark, order, payment    Your Stack, wishlist, checkout, fulfilment, refunds, returns
│     ├─ library, storage                  e-book files, signed links, watermarks, reading progress
│     ├─ collection, discovery             My Library shelves, catalogues, suggestions, Book Finder
│     ├─ review, notification, mail        reviews, in-app and email notifications
│     ├─ inventory, audit                  stock ledger, audit log
│     └─ config, common, seed              security, client IP, errors, rate limits, sample data
│  └─ src/main/resources/db/migration(-tidb)/   Flyway SQL for MySQL and TiDB
├─ bookmarked-web/                 React app (features/: catalog, stack, checkout, orders, library, discover, series, admin…)
├─ render.yaml · docker-compose.yml
└─ .github/                        CI, keep-warm ping, Dependabot
```

## Credits

Book data from [Open Library](https://openlibrary.org) and, when configured, Google Books. Free editions are found
through [Gutendex](https://gutendex.com) (Project Gutenberg's catalogue) and the Internet Archive. The bundled classics
are public-domain texts, typeset for BookMarked.
