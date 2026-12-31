# Security policy

## Reporting a vulnerability

Please use **Report a vulnerability** on the repository's Security tab rather than
a public issue. Include the steps to reproduce it and what an attacker gains.

## What CipherVault protects against

| Threat | Protection |
|---|---|
| Stolen storage bucket or disk | Files are AES-256-GCM encrypted, each under its own key |
| Stolen database | File keys and TOTP secrets are encrypted under the master key, passwords use bcrypt, and session, access, share and email tokens are stored only as hashes |
| Altered files | Authenticated decryption fails, the download is refused, and a metric fires an alert |
| Stolen refresh token | Tokens rotate on every use; replaying a spent one revokes the session |
| Password guessing | Rate limits per IP and per account, and optional two-factor authentication |
| Leaked access token | Tokens expire, are limited to file scopes, can be revoked, and can't manage the account |
| Script injection in the web app | A strict content security policy, and access tokens held only in memory |

## What it doesn't

- **It isn't end-to-end encrypted.** The server holds the master key and decrypts
  files to serve them, so someone who controls a running server can read them.
- **Files aren't scanned for malware.** Uploads are limited to PDF, PNG and JPEG,
  checked by content rather than by name.
- **The master key comes from an environment variable.** A cloud KMS would keep it
  out of the process; only `backend/src/services/encryption.service.ts` and
  `keyRotation.ts` would change.
