# 🔐 CipherVault

[![CI](https://github.com/pranitap123/CipherVault/actions/workflows/ci.yml/badge.svg)](https://github.com/pranitap123/CipherVault/actions/workflows/ci.yml)

CipherVault is an encrypted file storage platform with role-based access control, two-factor authentication, expiring share links and a searchable audit trail. It is built with TypeScript, Node.js, PostgreSQL, Redis and React.

**Live Demo:** https://cipher-vault-ipz3224bk-pranita-panchal.vercel.app

---

## ✨ Features

### Security & Encryption
- **Envelope encryption (AES-256-GCM):** every file has its own random key, which is itself encrypted under a master key
- **Tamper detection:** an altered file fails to decrypt instead of returning garbage
- **Master key rotation without downtime:** re-wraps the file keys, not the files
- **Rate limiting** per IP and per account

### Accounts
- Short-lived access tokens, with refresh tokens that rotate and detect reuse
- Two-factor authentication (TOTP) with recovery codes
- Email verification and password reset, with a fallback email provider
- See your signed-in devices and sign them out
- Scoped, expiring access tokens for scripts

### Files
- A seal for every file: its 16-byte authentication tag, drawn as 16 tiles
- Folders, favorites, search, previews, renaming, and a trash that empties itself after 30 days
- Share links with an expiry, an optional password and a download limit
- Storage on local disk or any S3-compatible service

### Administration
- USER and ADMIN roles, enforced on the server
- Audit log of sign-ins, file access, sharing and admin actions, with filters by date, action and user
- Demo accounts are confined to demo data

### Operations
- Background jobs on BullMQ with retries, in a separate worker
- OpenTelemetry traces that follow a request through the queue to the worker
- Prometheus metrics and alert rules, structured logs, health and readiness checks
- Graceful shutdown, non-root containers, settings validated at startup

---

## 🏗 Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS |
| **Backend** | Node.js 22, Express 5, TypeScript, Prisma, Zod |
| **Data** | PostgreSQL 16, Redis, BullMQ, local disk or S3 |
| **Observability** | OpenTelemetry, Jaeger, Prometheus, Pino |
| **Testing** | Vitest, Supertest, Playwright |
| **Infrastructure** | Docker Compose, GitHub Actions, GitLab CI, Render, Vercel |

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the parts fit together and why.

---

## 🚀 Getting Started

### Docker Compose (recommended)

```bash
git clone https://github.com/pranitap123/CipherVault.git
cd CipherVault
cp .env.example .env    # then fill in JWT_SECRET and MASTER_KEY
docker compose up --build
```

In another terminal, create the demo accounts:

```bash
docker compose exec backend node dist/scripts/seed.js
```

| URL | What it is |
|---|---|
| http://localhost:5173 | Web app |
| http://localhost:3000/api-docs | API documentation |
| http://localhost:8025 | Outgoing email, caught by Mailpit |

For Jaeger (http://localhost:16686) and Prometheus (http://localhost:9090), uncomment the last two settings in `.env` and run `docker compose --profile observability up --build`.

### Without Docker

You need Node.js 22+ and PostgreSQL. Redis is optional.

```bash
cd backend
cp .env.example .env    # then fill in the required settings
npm ci
npx prisma migrate deploy
npm run prisma:seed
npm run dev
```

```bash
cd frontend
npm ci
npm run dev
```

Without `SMTP_URL`, the API prints emails to its log. If you set `REDIS_URL`, also run `npm run dev:worker`.

### Demo Accounts

- **Admin:** `admin@ciphervault.dev` / `ChangeMe123!`
- **Member:** `demo@ciphervault.dev` / `DemoPass123!`

The seed script also gives them sample documents. These passwords are public, so both accounts see only demo data. To create a real admin, set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` when running the seed script.

---

## 🧪 Testing

```bash
cd backend
npm run test:coverage
```

110 unit and integration tests run against real PostgreSQL and Redis and cover 95% of lines. They need PostgreSQL with a `ciphervault_test` database and Redis; override the addresses with `TEST_DATABASE_URL` and `TEST_REDIS_URL`.

11 browser tests run against the production images. Start the stack with `RATE_LIMIT_AUTH_MAX=100` in `.env`, seed it, then:

```bash
cd e2e
npm ci
npx playwright install chromium
npm test
```

---

## 📖 API

The OpenAPI document is generated from the schemas that validate requests. Browse it at `/api-docs` or download `/openapi.json`.

```bash
# With an access token from Settings → Access tokens
curl http://localhost:3000/files -H "Authorization: Bearer $TOKEN"
curl http://localhost:3000/files -H "Authorization: Bearer $TOKEN" -F file=@report.pdf
```

---

## 📁 Project Structure

```text
CipherVault/
├── backend/
│   ├── prisma/           Schema and migrations
│   ├── src/
│   │   ├── account/      Profile, devices, two-factor, access tokens
│   │   ├── admin/        Admin routes
│   │   ├── audit/        Audit log
│   │   ├── auth/         Sign-in, sessions, password reset
│   │   ├── config/       Settings, logging, metrics, API docs
│   │   ├── files/        Upload, download, trash
│   │   ├── folders/
│   │   ├── mail/         Email with provider fallback
│   │   ├── middlewares/
│   │   ├── queue/        Background jobs
│   │   ├── scripts/      Seeding and key rotation
│   │   ├── services/     Encryption
│   │   ├── shares/       Share links
│   │   ├── storage/      Local disk and S3
│   │   ├── server.ts     API entry point
│   │   └── worker.ts     Worker entry point
│   └── tests/
├── frontend/             React app
├── e2e/                  Browser tests
├── ops/prometheus/       Scrape config and alerts
├── docs/                 Architecture and runbook
└── docker-compose.yml
```

---

## 🚀 Deployment

### Backend (Render)

Create a web service from the `backend` directory's Dockerfile, with a Render PostgreSQL database.

| Setting | Value |
|---|---|
| `DATABASE_URL`, `JWT_SECRET`, `MASTER_KEY` | Required |
| `FRONTEND_URL` | The web app's origin, such as `https://your-app.vercel.app`. The API won't start without it. |
| `TRUST_PROXY` | `1` |
| `STORAGE_DRIVER` and `S3_*` | Use S3 or Cloudflare R2. Render's default disk is erased on every deploy. |
| `SMTP_URL`, `MAIL_FROM` | Needed for verification and password reset emails |
| `REDIS_URL` | Optional. Add `WORKER_INLINE=true` to run the worker in the same service. |

To create the demo accounts, run `node dist/scripts/seed.js` in the service itself, or anywhere with the same settings. It encrypts the sample documents, so `MASTER_KEY` and the storage settings must match.

[backend/.env.example](backend/.env.example) lists every setting. Apply migrations before each deploy:

```bash
cd backend
DATABASE_URL="postgres://..." npx prisma migrate deploy
```

### Frontend (Vercel)

Import the repository with `frontend` as the root directory and set `VITE_API_URL` to the backend's URL.

Some browsers block cookies between unrelated sites, which signs users out on reload. To avoid that, serve both under one domain, such as `app.example.com` and `api.example.com`, and set `COOKIE_SAMESITE=lax`.

[docs/RUNBOOK.md](docs/RUNBOOK.md) covers backups, key rotation and alerts. [CHANGELOG.md](CHANGELOG.md) has the steps for upgrading from 1.x.

---

## 🔒 Security

[SECURITY.md](SECURITY.md) explains how to report a vulnerability, what CipherVault protects against, and what it doesn't. In short, files are encrypted at rest, not end to end: the server can decrypt them.

---

## 📄 License

MIT. See [LICENSE](LICENSE).

---

## 👩‍💻 Author

**Pranita Panchal**
- GitHub: https://github.com/pranitap123
- Portfolio: https://portfolio-site-chi-plum.vercel.app/
