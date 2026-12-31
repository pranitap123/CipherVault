# Changelog

## 2.0.0 - 2026-12-31

### Added
- Sessions with rotating refresh tokens and reuse detection; view and sign out devices
- Email verification and password reset, with a fallback email provider
- Two-factor authentication with recovery codes
- Access tokens for scripts, limited to file scopes
- Folders, favorites, renaming, search, and a trash that empties itself after 30 days
- Share links with an expiry, an optional password and a download limit
- Audit log filters by date, action and user, and an activity page for each account
- Background jobs on BullMQ, with a separate worker
- S3-compatible storage, and a storage quota per user
- Seals: each file's authentication tag, returned by the API as `seal` and drawn as tiles across the web app
- File previews, and sample documents in the demo accounts
- OpenTelemetry traces, Prometheus metrics and alert rules
- CI for GitHub and GitLab, and browser tests against the production images

### Changed
- The web app has a new design, in light and dark, and the landing page encrypts text live so visitors can see tampering refused.
- The API validates its settings at startup, and `FRONTEND_URL` is required in production.
- Node.js 22 or later is required.
- Demo accounts see only demo data and can't change their credentials.
- Lists are paginated, and errors have one consistent shape.

### Fixed
- Rotating the master key would have made files from before envelope encryption
  unreadable. They are now upgraded instead.
- `npm ci` failed because the lock files were out of date.

### Upgrading from 1.x
1. Back up the database.
2. Set `FRONTEND_URL` and, behind a proxy, `TRUST_PROXY`.
3. Run `npx prisma migrate deploy`, then deploy the API, then the web app.
4. Everyone has to sign in again.
5. `admin@ciphervault.dev` is now a demo account. Create a real admin with
   `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` (see the README).
