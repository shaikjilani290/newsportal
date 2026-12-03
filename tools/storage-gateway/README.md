# Storage gateway (cPanel / shared hosting)

Single-file PHP 8.2+ object store used when media has to live on shared hosting
instead of local disk or S3.

## Install

1. Upload `index.php`, `.htaccess` and create a writable `storage/` directory.
2. Generate a secret: `php -r "echo bin2hex(random_bytes(32));"`
3. Put it in `config/local.php` (checked out of version control) **or** in the
   hosting panel as `GATEWAY_SECRET`. `config()` reads `getenv` first; the
   `config/local.php` file is read by `config/bootstrap.php` when present.
   Environment variables set through cPanel *Setup PHP* are the recommended path.
4. Set `GATEWAY_STORAGE_ROOT` to a path **outside** the web root when possible.
5. Point the API at it:
   `STORAGE_DRIVER=gateway`, `GATEWAY_URL=https://cdn.example.com`,
   `GATEWAY_PUBLIC_URL=https://cdn.example.com/media`, same `GATEWAY_SECRET`.

## Endpoints

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | none | Liveness probe |
| POST | `/upload?path=key` | HMAC | Write object (body = bytes) |
| DELETE | `/delete?path=key` | HMAC | Delete object |
| HEAD | `/exists?path=key` | HMAC | Existence check |
| GET | `/list?prefix=p` | HMAC | List up to 10k objects |
| GET | `/usage?tenant=id` | HMAC | Tenant byte usage |
| POST | `/copy?from=a&to=b` | HMAC | Copy object |
| POST | `/move?from=a&to=b` | HMAC | Move object |
| GET | `/media/key` | public | Public media (blocked for sensitive keys) |
| GET | `/download?token=t` | signed token | Premium / original downloads |

## Signing

```
signature = hex(HMAC_SHA256(secret, METHOD + "\n" + pathWithQuery + "\n" + x-timestamp + "\n" + hex(sha256(body))))
```

Headers: `x-timestamp` (unix seconds or ms), `x-nonce` (16–200 chars, single use),
`x-signature`. Requests outside `GATEWAY_CLOCK_SKEW_SECONDS` (default 300) or with a
reused nonce are rejected.

Download tokens are `base64url(json).base64url(HMAC_SHA256(secret, json))` with
`{ key, tenantId, subscriptionId, exp, name }`.

## Limits

* Upload size: `GATEWAY_MAX_BYTES` (default 210 MB) — also enforced by PHP ini.
* Public reads refuse `*-high.webp`, `*original.pdf` and `private/` keys; those
  always require a signed URL.
