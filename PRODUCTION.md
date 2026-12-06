# Production Architecture

This document describes the production topology for the doctor appointment
platform and the difference between the free demo deployment and a real
production deployment.

Short version: the application code has production hardening in place, and a
self-hosted load-balanced Compose stack is included. A real production rollout
still needs managed infrastructure, backups, monitoring, load testing, and an
operations/security review. Free Render/Netlify tiers are demo-only.

## 1. Topology

### Self-hosted / single-region

```text
Internet
   |
   v
Cloudflare or another WAF/DDoS/TLS layer   (recommended)
   |
   v
Nginx edge container
  - TLS termination
  - serves the built SPA
  - reverse proxy + load balancer for /api/
  - per-IP rate limiting and connection limits
  - HSTS and security headers
   |
   +--> api-1  (stateless API, ENABLE_JOBS=false)
   +--> api-2  (stateless API, ENABLE_JOBS=false)
   |
   +--> worker (BullMQ jobs, no public HTTP)
   |
   +--> Postgres (private network, managed in production)
   +--> Redis    (private network, noeviction, managed in production)
   +--> S3/R2    (uploads; required for multi-node deployments)
```

The included `backend/docker-compose.prod.yml` implements the Nginx edge,
two API replicas, a separate worker, Postgres, Redis, health checks, restart
policies, private data network, and optional Prometheus.

### Managed-cloud production

For most teams this is the lower-risk option:

```text
Cloudflare
   |
   +--> Netlify/Vercel/CloudFront CDN    -> frontend
   |
   +--> Cloud load balancer / Render paid LB
           |
           +--> API instance 1
           +--> API instance 2+
           +--> worker instance/process

Managed Postgres (Neon/RDS/Cloud SQL)
Managed Redis (Upstash/ElastiCache/Memorystore)
S3/R2 object storage
Sentry/OpenTelemetry + metrics/log sink
```

Use a managed load balancer rather than a single self-hosted Nginx when you
need multi-node high availability. Use the Nginx stack for a single-host
deployment or as a reference for the edge configuration.

## 2. Why each component exists

- **Nginx edge**: one public origin for the SPA and API. It terminates TLS,
  serves static assets, proxies `/api/`, balances requests across API replicas,
  applies coarse rate/connection limits, and keeps refresh cookies first-party
  (`SameSite=Lax`). It uses `least_conn`, passive failover, Docker DNS
  resolution, and upstream keepalive.
- **Two or more API replicas**: the API is stateless for sessions (JWT access
  token + refresh token in a cookie). Requests can be routed to any replica.
  Each replica exposes `/health/live` and `/health/ready`; readiness returns
  `503` while draining.
- **Separate worker**: BullMQ jobs (notifications, cleanup, etc.) must not run
  inside every API replica. The worker runs `dist/worker.js` and exposes its
  own health endpoint on `WORKER_HEALTH_PORT` (default `4001`).
- **Managed Postgres**: primary + standby, automated backups, point-in-time
  recovery, monitoring, and connection pooling. Use the direct non-pooled URL
  for migrations and the pooled URL for the application when applicable.
- **Managed Redis**: BullMQ queues and rate-limit state. Use `noeviction` so
  queued jobs are not evicted. Enable TLS/auth in production.
- **Object storage**: local uploads are not shared across hosts. Multi-node
  deployments must use S3/R2-compatible storage. Signed URLs use
  `FILE_SIGNING_SECRET`.
- **Observability**: metrics, structured logs, request IDs, error tracking,
  uptime checks, and alerts. The repository includes Prometheus configuration
  and alert rules, but not a full Grafana/Sentry deployment.

## 3. What is implemented

- Production environment validation in `backend/src/config/env.ts`:
  - rejects localhost HTTP origins/APP_URL in production;
  - rejects default webhook/JWT/file-signing secrets;
  - requires live payment keys in production;
  - requires distinct JWT access/refresh/file-signing secrets;
  - requires S3 settings when `STORAGE_DRIVER=s3`.
- `FILE_SIGNING_SECRET` is separate from JWT secrets and is used by
  `backend/src/utils/signedUrl.ts`.
- Graceful API shutdown in `backend/src/server.ts`:
  - readiness draining via `markNotReady()`;
  - closes queue workers, Redis, and Prisma;
  - HTTP keepalive/header/request timeouts;
  - forced exit after `SHUTDOWN_TIMEOUT_MS`.
- Dedicated worker process in `backend/src/worker.ts` with:
  - `/health/live` and `/health/ready`;
  - Redis readiness check;
  - graceful shutdown.
- Nginx edge config in `backend/nginx/conf.d/default.conf`:
  - HTTP to HTTPS redirect, TLS, HSTS, security headers;
  - SPA static serving and cache headers;
  - two API upstreams with `least_conn`, `resolve`, keepalive, failover;
  - `/health` proxying, `/metrics` denied externally;
  - rate and connection limits.
- Edge image in `deploy/nginx/Dockerfile` builds the SPA with
  `VITE_API_URL=/api/v1` and serves it from Nginx.
- `backend/docker-compose.prod.yml` runs Postgres, Redis, migrations,
  `api-1`, `api-2`, worker, Nginx, and optional Prometheus with health checks,
  private networks, logging rotation, and resource limits.
- CI in `.github/workflows/ci.yml` runs backend and frontend checks, builds the
  Docker image, and has gated Render/Netlify deploy jobs for the free demo.
- Netlify demo headers in `netlify.toml`: HSTS, nosniff, frame deny,
  referrer policy, permissions policy, immutable asset caching, API no-store.

## 4. Self-hosted deployment

### Prerequisites

- A Linux host with Docker Engine and Compose v2.
- A domain, DNS records, and TLS certificates.
- Strong secrets stored outside Git.
- For multi-node/horizontal scaling: managed Postgres, Redis, and S3/R2.
- Nginx 1.27.3 or newer if you modify the image; the upstream `resolve`
  directive requires it. The included `nginx:1.27-alpine` image is intended to
  satisfy this, but pin/verify the exact patch version before production.
- If Cloudflare or another proxy is in front of Nginx, increase
  `TRUST_PROXY_HOPS` to match the number of trusted proxy hops (one Nginx plus
  one CDN = 2). Incorrect hop counts weaken client-IP/rate-limit correctness.

### Certificates

For local testing:

```sh
cd backend
sh scripts/generate-dev-certs.sh
```

For production, use Let's Encrypt, your cloud provider's certificate service,
or a Cloudflare Origin Certificate. Place `fullchain.pem` and `privkey.pem` in
`backend/nginx/certs/`. The directory is intentionally excluded from Git.
For ACME HTTP-01 challenges, mount the webroot at `backend/nginx/certbot/`.

### Required environment

Create `backend/.env` or inject the same variables from your secret manager.
At minimum:

```dotenv
PUBLIC_APP_URL=https://app.example.com
POSTGRES_USER=app_user
POSTGRES_PASSWORD=<strong-random-password>
POSTGRES_DB=doctor_appt

JWT_ACCESS_SECRET=<32+ random chars>
JWT_REFRESH_SECRET=<different 32+ random chars>
FILE_SIGNING_SECRET=<different 32+ random chars>
PAYMENT_WEBHOOK_SECRET=<provider webhook secret>

PAYMENT_MODE=live
RAZORPAY_KEY_ID=<live key>
RAZORPAY_KEY_SECRET=<live secret>
RAZORPAY_WEBHOOK_SECRET=<live webhook secret>

STORAGE_DRIVER=s3
S3_ENDPOINT=<provider endpoint, if not AWS>
S3_REGION=<region>
S3_BUCKET=<private bucket>
S3_ACCESS_KEY_ID=<key>
S3_SECRET_ACCESS_KEY=<secret>
S3_FORCE_PATH_STYLE=true|false
```

Set SMTP values and any provider credentials used by the application. Do not
reuse development/demo secrets. See `backend/.env.example` and
`backend/src/config/env.ts` for the complete contract.

The reference Compose file builds `DATABASE_URL` from `POSTGRES_PASSWORD`. Use a
URL-safe password (letters, digits, `-`, `_`, `.`, `~`) or edit the connection
string/URL-encode the password if it contains reserved characters such as
`@`, `:`, `/`, `?`, or `#`. `PUBLIC_APP_URL` and `CORS_ORIGINS` must be exact
HTTPS origins without a trailing slash.

### Start the stack

```sh
cd backend
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml ps
```

The one-shot `migrate` service runs `prisma migrate deploy` before the API
containers start. Run the seed only for a new demo/staging database, from a
machine with the backend dev dependencies:

```sh
cd backend
$env:DATABASE_URL = "postgresql://..."
npx prisma migrate deploy
npm run db:seed
```

Do not seed a real production database with demo accounts unless those accounts
are intended and their passwords have been changed.

### Rolling updates

Run migrations once, then replace one API replica at a time while Nginx routes
traffic to the healthy replica:

```sh
cd backend
docker compose -f docker-compose.prod.yml run --rm migrate
docker compose -f docker-compose.prod.yml up -d --no-deps --build api-1
docker compose -f docker-compose.prod.yml up -d --no-deps --build api-2
docker compose -f docker-compose.prod.yml up -d --no-deps --build worker
docker compose -f docker-compose.prod.yml up -d --no-deps --build nginx
```

Verify `/health/ready` and a smoke-test booking flow after each step. Keep the
previous image tag available for rollback. For true zero-downtime and multi-node
failover, use a managed load balancer and an orchestrator.

### Scaling

- Add `api-3` with the same image/environment and add it to the Nginx upstream,
  or put the API containers behind a managed load balancer.
- Do not scale API replicas while uploads are on a host-local volume unless all
  replicas share that volume on the same host. Use S3/R2 for multi-node.
- Scale workers independently from API replicas. Keep queue concurrency within
  CPU, Redis, database, and provider rate limits.
- A single-host Docker deployment is not highly available. Host loss takes down
  the edge, database, Redis, and workers together.

## 5. Managed-cloud production

Recommended baseline:

- Cloudflare in front for DNS, WAF, DDoS protection, and TLS.
- Frontend on Netlify/Vercel/CloudFront with the API on a same-site custom
  domain (for example `app.example.com` and `api.example.com`) or through a
  same-origin proxy.
- API on Render paid with 2+ instances and health checks, or AWS ALB + ECS/
  Fargate, or Kubernetes.
- Managed Postgres with backups/PITR; managed Redis with persistence and
  `noeviction`; S3/R2 for uploads.
- Centralized logs, metrics, uptime checks, and error tracking.

The free Render/Netlify path in `DEPLOYMENT.md` is not this topology. It has a
single free instance, sleeps after inactivity, has ephemeral storage, and no
managed HA database.

## 6. Security checklist

- [ ] HTTPS everywhere; HSTS enabled at the edge.
- [ ] Strong, unique JWT, file-signing, webhook, and database secrets.
- [ ] Production env validation passes with no demo/default secrets.
- [ ] Cookies are `HttpOnly`, `Secure` in production, and scoped to the refresh
      route; `SameSite=Lax` works with the same-origin proxy.
- [ ] CORS allows only the production origin(s); no localhost in production.
- [ ] Rate limits at the edge and in the app. The app limiter is per-instance;
      for a single global limit across replicas, back it with Redis.
- [ ] Upload size/type validation, private buckets, signed URLs, and malware
      scanning if user files are accepted.
- [ ] Database and Redis are not publicly exposed; use private networking.
- [ ] Least-privilege database/object-storage credentials.
- [ ] Backups encrypted, restore tested, and retention defined.
- [ ] Medical/PII data handling, consent, retention, audit logging, and
      applicable legal/compliance requirements reviewed by the business.
- [ ] Remove or rotate demo accounts before public use.
- [ ] Dependency and container image scanning in CI.
- [ ] A content security policy is deferred because Razorpay/Jitsi may require
      third-party scripts/frames; add and test a CSP before enforcing it.

## 7. Reliability and operations

- **Health checks**: `/health/live` for process liveness and `/health/ready`
  for dependency readiness. Nginx/Compose use readiness. A load balancer should
  stop sending traffic when readiness fails.
- **Graceful drain**: on SIGTERM the API marks itself unready, stops accepting
  new work, closes workers/Redis/Prisma, and exits within the shutdown timeout.
- **Migrations**: use `prisma migrate deploy` once per release, never
  `migrate dev` in production. Back up the database before destructive changes.
- **Backups**: use managed Postgres PITR where possible. The included
  `backend/scripts/backup-postgres.sh` and `backup-uploads.sh` can be scheduled
  for self-hosted data; test `restore-postgres.sh` regularly.
- **Redis**: enable persistence/AOF and `noeviction`; monitor memory and queue
  depth. Losing Redis loses queued jobs.
- **Object storage**: enable versioning/lifecycle rules and restrict public
  access.
- **Observability**: scrape `/metrics` internally per API replica; ship logs to
  a central store; alert on 5xx rate, latency, readiness failures, queue depth,
  database connections, disk, and certificate expiry.
- **Runbooks**: document deploy, rollback, restore, certificate renewal, secret
  rotation, and incident response.

## 8. Capacity and database connections

Estimate Postgres connections before scaling:

```text
API replicas * connection_limit
+ worker connection_limit
+ migration/admin reserve
<= database max_connections with headroom
```

The Compose file uses `connection_limit=10` per API replica and `5` for the
worker as a starting point, not a universal answer. Use a managed pooler
(PgBouncer/Prisma Accelerate/provider pooler) for larger deployments and verify
Prisma's pooling behavior. Load-test with realistic booking/search/upload
traffic before choosing replica counts and instance sizes.

## 9. CI/CD for production

The current workflow validates the app and the free-demo deployment. A real
production pipeline should:

1. Build and scan immutable images tagged with the commit SHA.
2. Run backend/frontend tests and migrations in a staging database.
3. Run `prisma migrate deploy` once against production during a controlled
   release.
4. Roll API replicas one at a time behind the load balancer.
5. Run smoke tests against the public URL.
6. Keep the previous image tag for rollback; automate rollback on failed
   readiness/smoke checks.
7. Deploy the worker separately from the API.

Do not run migrations from every API replica at startup in a multi-replica
deployment.

## 10. Go-live checklist

- [ ] Managed Postgres/Redis/S3 selected and provisioned.
- [ ] Domain, DNS, TLS, WAF, and HSTS configured.
- [ ] Production secrets in a secret manager; demo secrets removed.
- [ ] Live payment/webhook credentials verified with a small real transaction.
- [ ] Email/SMS delivery verified; provider limits and retries understood.
- [ ] Backups enabled and a restore drill completed.
- [ ] Metrics, logs, alerts, uptime checks, and error tracking active.
- [ ] Load test completed; capacity and DB connection limits validated.
- [ ] Security review and dependency/image scans completed.
- [ ] Privacy/medical-data compliance review completed.
- [ ] Demo users/clinics removed or credentials rotated.
- [ ] Runbook and rollback plan approved.
- [ ] On-call ownership and escalation path defined.

## 11. Known gaps

- The included Compose stack is a single-host reference, not multi-AZ HA.
- The self-hosted Postgres/Redis containers are not managed services and do not
  provide automated off-host backups/PITR by themselves.
- Redis has no password in the reference Compose stack; it is isolated on a
  private Docker network. Add TLS/auth for multi-host or managed deployments.
- The application rate limiter stores counters in memory per process. The edge
  limit is shared per edge instance, but a globally consistent API limit needs
  a Redis-backed store.
- Sentry/OpenTelemetry, a Grafana dashboard, and automated backup timers are not
  included as running services.
- CI does not deploy the self-hosted stack; it only validates/builds images and
  deploys the free demo.
- No load test or capacity benchmark has been run.
- CSP is intentionally not enforced because of third-party payment/video
  integrations.

Production readiness is an operational state, not just a Docker Compose file.
Complete the checklist above for the chosen hosting model before handling real
patient or payment data.
