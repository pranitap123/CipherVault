# Architecture

```mermaid
flowchart LR
  Browser["React app"] -->|HTTPS| API["API (Express)"]
  Scripts["Scripts with access tokens"] -->|HTTPS| API
  API --> PG[("PostgreSQL")]
  API --> Blobs[("Encrypted files<br/>disk or S3")]
  API -->|jobs, rate limits| Redis[("Redis")]
  Redis --> Worker
  Worker --> PG
  Worker --> Blobs
  Worker -->|SMTP, with fallback| Mail["Email"]
  API -.->|traces| Jaeger
  Worker -.->|traces| Jaeger
  Prometheus -.->|scrapes| API
  Prometheus -.->|scrapes| Worker
```

The API and the worker are the same image with different entry points
(`server.ts`, `worker.ts`). Redis is optional: without it, jobs run inside the API
process and rate limits apply per instance. That suits one small instance; run
Redis and a worker for anything larger.

## Encryption

Each file is encrypted with its own random 256-bit key using AES-256-GCM. That key
is then encrypted ("wrapped") under the master key and stored on the file's row.

- Changing the master key re-wraps small keys instead of re-encrypting files.
- Neither the database nor the file storage is enough on its own to read a file.
- GCM authenticates as well as encrypts, so an altered file fails to decrypt
  instead of returning garbage.

Files from the first version used AES-256-CBC directly under the master key. They
stay readable, and the next key rotation upgrades them.

Files are encrypted in memory. That is simple and safe at the 5 MB upload limit;
raising the limit much further would call for streaming, chunked encryption.

## Sign-in and sessions

- **Access token:** a JWT that lasts 15 minutes and is held only in the browser's
  memory. Every request also checks the session row, so signing out a device works
  at once rather than when the token expires. The cost is one indexed read.
- **Refresh token:** a random value in an httpOnly cookie, replaced on every use.
  If a spent one comes back, either a thief or the victim is replaying it, and the
  server can't tell which, so it revokes the session. A 10-second grace period
  covers a client that lost the response and retried.
- **Two-factor codes** (RFC 6238) are accepted once each. Recovery codes are hashed.
- **Access tokens for scripts** (`cvpat_…`) are limited to file scopes and can't
  touch account or admin routes.
- **CSRF:** requests that rely on the cookie must come from an allowed origin.
  Everything else needs an `Authorization` header, which other sites can't set.

## Consistency between the database and file storage

No transaction covers both, so the order of steps decides what a crash leaves behind:

- **Upload:** file first, row second. A crash leaves a stray file nobody can decrypt.
- **Delete:** row first, file second, as a background job that retries.

Either way a user never sees a listed file whose content is gone.

Checks that count something, such as the storage quota, hold a per-user PostgreSQL
advisory lock, so parallel requests can't all slip under the limit.

## Background jobs

| Job | What it does |
|---|---|
| `email.verify`, `email.password-reset` | Creates a one-time token and sends the link |
| `blob.delete` | Deletes an encrypted file from storage |
| `maintenance.cleanup` | Hourly: expired sessions and tokens, and trash older than 30 days |

Jobs run up to five times with exponential backoff, so every handler is safe to
repeat. Email tokens are created inside the job, so a usable token never sits in
Redis. If Redis is unreachable when a job is queued, the job runs in the API process.

Email goes to the primary SMTP provider and falls back to a second one if it fails.

## Lists

Lists use keyset pagination on `(created_at, id)`. Unlike `OFFSET`, it stays fast on
later pages and doesn't skip or repeat rows when data changes between requests.

## Demo accounts

The landing page publishes the demo passwords, so those accounts are marked
`is_demo`. They can't change their credentials, and the demo admin sees only demo
users, files and audit entries.

## Observability

- **Logs:** JSON, with a request id that is also returned in `X-Request-Id`, and a
  trace id when tracing is on.
- **Metrics:** request and job durations, email attempts, and failed integrity
  checks. Alerts are in `ops/prometheus/alerts.yml`.
- **Traces:** OpenTelemetry. The trace context travels with each job, so one trace
  covers the request, the queue, the worker and their queries.

## API documentation

`/openapi.json` is generated from the same Zod schemas that validate requests, and a
test fails if a route is missing from it.
