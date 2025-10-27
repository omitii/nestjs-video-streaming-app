# NestJS Video Streamer

A minimal NestJS proxy streamer that accepts a remote video URL and proxies it to the client while preserving Range requests (so browsers can seek).

**Security note:** Proxying arbitrary URLs is an SSRF risk. This example includes a simple host allowlist via `ALLOWED_HOSTS`. For production you should add authentication, rate limiting, and more robust URL validation.
