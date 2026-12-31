# Runbook

Commands assume Docker Compose. Elsewhere, run the `node dist/…` part in the API's
environment.

## Health

| Endpoint | Meaning |
|---|---|
| `GET /health` | The process is up. Use it for restarts. |
| `GET /health/ready` | The database and storage respond. Use it for routing traffic. `degraded` means only Redis is down. |
| `GET /metrics` | Prometheus metrics. Needs `Authorization: Bearer $METRICS_TOKEN` in production. |

## Deploying

1. Back up the database.
2. Apply migrations: `npx prisma migrate deploy`. Compose does this by itself.
3. Deploy the API and the worker, then the web app.

On SIGTERM both processes finish what they are doing, for up to 25 seconds. Give
them at least 30 before killing them.

## Rotating the master key

Do this on a schedule, and right away if the key may have leaked.

1. Back up the database and keep the old key somewhere safe.
2. Generate a key: `openssl rand -hex 32`.
3. Set `MASTER_KEY` to the new key and `MASTER_KEY_PREVIOUS` to the old one, then
   restart the API and the worker. Data under either key stays readable. With
   several API instances, those still on the old settings can't read files uploaded
   through the new ones until the rollout finishes.
4. Re-wrap everything: `docker compose exec backend node dist/scripts/rotateMasterKey.js`.
   It is safe to run again.
5. When it reports `Failed: 0`, remove `MASTER_KEY_PREVIOUS` and restart.

Keep the old key for as long as you keep backups made before the rotation.

If the key leaked together with a copy of the database, rotation doesn't protect
the files in that copy.

## Rotating JWT_SECRET

Change it and restart. Access tokens stop working and the web app replaces them
with its refresh cookie, so users stay signed in.

## Backups

You need all three, and the key must not be stored next to the other two:

- **Database:** `docker compose exec -T postgres pg_dump -U ciphervault -Fc ciphervault > ciphervault.dump`
- **Files:** the `uploads_data` volume, or versioning on the S3 bucket. They are already encrypted.
- **`MASTER_KEY`:** in a password manager or secret store.

Back up the database before the files. Practise restoring:

```bash
docker compose exec -T postgres pg_restore -U ciphervault -d ciphervault --clean --if-exists < ciphervault.dump
```

## Alerts

**InstanceDown** — Read the logs: `docker compose logs --tail 100 backend worker`.
"Invalid environment variables" names the setting to fix.

**HighErrorRate** — Check `/health/ready`, then search the logs for `"level":50`. A
user's `X-Request-Id` finds their request; its `trace_id` opens the trace in Jaeger.

**HighLatency** — Find the slow route in Prometheus, then a slow trace for it.
Usually it is a slow query or a saturated database.

**FileIntegrityFailure** — The log line has the `fileId`. If many files fail at
once, `MASTER_KEY` is probably wrong: put the right one back, since nothing was
changed. If it is one file, its stored content was altered or damaged: restore that
object from backup and find out who can write to the storage.

**JobsFailing** — The worker log names the job and the error. Failed jobs stay in
Redis for 14 days.

**EmailProviderFailing** — Check the provider's status and credentials. Emails go
out through `SMTP_FALLBACK_URL` if it is set.

## Common problems

**Users are signed out on every reload.** The browser isn't keeping the refresh
cookie. If the web app and API are on different sites, some browsers block it; put
both under one domain, such as `app.example.com` and `api.example.com`, and set
`COOKIE_SAMESITE=lax`. Also check that `FRONTEND_URL` matches the web app's origin.

**Everyone hits the rate limit together.** `TRUST_PROXY` is too low, so every
request appears to come from the proxy.

**A user lost their phone and recovery codes.** Confirm who they are first, then:

```sql
BEGIN;
UPDATE users SET mfa_secret = NULL, mfa_enabled_at = NULL, mfa_last_step = NULL WHERE email = '…';
DELETE FROM recovery_codes WHERE user_id = (SELECT id FROM users WHERE email = '…');
COMMIT;
```
