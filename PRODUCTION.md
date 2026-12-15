# Production Architecture

This document describes the production topology for the doctor appointment
platform and the difference between the free demo deployment and a real
production deployment.

Short version: the application code, CI/CD, and edge hardening are in place,
and a self-hosted load-balanced Compose stack plus monitoring profile are
included. A real production rollout still needs managed infrastructure,
backups, a real alert receiver/dashboard, staging load tests, and an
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
   +--> api    (stateless, ENABLE_JOBS=false; 2+ replicas share this DNS name)
   |
   +--> worker (BullMQ jobs, no public HTTP)
   |
   +--> Postgres (private network, managed in production)
   +--> Redis    (private network, noeviction, managed in production)
   +--> S3/R2    (uploads; required for multi-node deployments)
```

The included `backend/docker-compose.prod.yml` implements the Nginx edge,
two API replicas by default (scalable through the shared `api` Docker DNS name),
a separate worker, Postgres, Redis, health checks, restart policies, private
data network, and optional Prometheus/Alertmanager/Grafana
(`--profile monitoring`).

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
  for migrations and the pooled URL for the application when Prisma `directUrl`
  support is configured; otherwise use the direct URL for both and run
  migrations once.
- **Managed Redis**: BullMQ queues and rate-limit state. Use `noeviction` so
  queued jobs are not evicted. Enable TLS/auth in production.
- **Object storage**: local uploads are not shared across hosts. Multi-node
  deployments must use S3/R2-compatible storage. Local-disk mode signs downloads
  with `FILE_SIGNING_SECRET`; S3/R2 mode returns short-lived provider presigned
  URLs instead.
- **Observability**: metrics, structured logs, request IDs, error tracking,
  uptime checks, and alerts. The Compose monitoring profile includes Prometheus,
  Alertmanager, and Grafana with a provisioned Prometheus datasource. Add a real
  Alertmanager receiver and Grafana dashboard before relying on notifications;
  Sentry/OpenTelemetry are still not wired in.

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
  - HTTP to HTTPS redirect, TLS, HSTS, security headers, OCSP stapling;
  - SPA static serving and cache headers;
  - the `api` DNS name with `resolve` (all Compose replicas), `least_conn`,
    keepalive and failover, so scaling needs no Nginx edit or reload;
  - `/health` proxying, `/metrics` denied externally;
  - rate and connection limits;
  - validated `X-Request-ID` propagation.
- Real client IP handling in `backend/src/middleware/clientIp.ts`:
  - trusts Netlify (`X-NF-Client-Connection-IP`), Cloudflare
    (`CF-Connecting-IP`), and nginx (`X-Real-IP`) before falling back to
    Express `req.ip`; `00-realip.conf` restores Cloudflare addresses at nginx.
- Redis-backed API rate limiting in `backend/src/middleware/rateLimit.ts` when
  `REDIS_URL` is set, so limits are shared across API replicas. Tests and
  single-process dev can force memory with `RATE_LIMIT_STORE=memory`.
- Edge image in `deploy/nginx/Dockerfile` builds the SPA with
  `VITE_API_URL=/api/v1` and serves it from Nginx.
- `backend/docker-compose.prod.yml` runs Postgres, Redis, migrations, an `api`
  service (2 replicas by default via `deploy.replicas`), worker, Nginx, and
  optional Prometheus/Alertmanager/Grafana with health checks, private networks,
  logging rotation, and resource limits. API/worker/Nginx run read-only with
  dropped capabilities; Nginx keeps only `CHOWN`, `DAC_OVERRIDE`, `KILL`,
  `NET_BIND_SERVICE`, `SETGID`, and `SETUID` for cert reads, binding, signaling
  its workers, and its entrypoint. Prometheus uses Docker DNS SD to discover
  every API replica.
- `backend/scripts/init-certs.sh` and `renew-certs.sh` issue/renew Let's Encrypt
  certificates and reload Nginx.
- CI in `.github/workflows/ci.yml` runs backend/frontend checks, production
  dependency audits, builds/scans Docker images, validates Compose and the
  read-only edge,
  pushes GHCR images, optionally migrates Neon, deploys the free demo, and runs
  live smoke tests. `keepalive.yml` warms the free services; `loadtest.yml` is a
  manual k6 workflow.
- `deploy/render.production.yaml` is the paid production reference: 2+ web
  instances, a dedicated worker, pre-deploy migrations plus RBAC seeding, an
  environment group, and S3 uploads.
- Netlify demo headers in `netlify.toml`: HSTS, nosniff, frame deny,
  referrer policy, permissions policy, immutable asset caching, API no-store.
  The Netlify build command also runs frontend lint/tests before building.

## 4. Self-hosted deployment

### Prerequisites

- A Linux host with Docker Engine and Compose v2.
- A domain, DNS records, and TLS certificates.
- Strong secrets stored outside Git.
- For multi-node/horizontal scaling: managed Postgres, Redis, and S3/R2.
- Nginx 1.27.3 or newer; the upstream `resolve` directive requires it. The
  edge image is pinned to `nginx:1.27.5-alpine`; keep the patch pin when
  upgrading so the config cannot run on an older image that lacks `resolve`.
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

The included Let's Encrypt flow bootstraps with a self-signed certificate so
Nginx can start, then obtains the real certificate:

```sh
cd backend
sh scripts/generate-dev-certs.sh
docker compose -f docker-compose.prod.yml up -d
DOMAIN=app.example.com EMAIL=ops@example.com sh scripts/init-certs.sh
```

Schedule `DOMAIN=app.example.com sh scripts/renew-certs.sh` (for example twice
daily via cron or a systemd timer). The script renews, copies the new
certificate, and reloads Nginx.

### Required environment

Create `backend/.env` or inject the same variables from your secret manager.
At minimum:

```dotenv
PUBLIC_APP_URL=https://app.example.com
# CDN + Nginx = 2; Nginx only = 1; no proxy = 0.
TRUST_PROXY_HOPS=2
POSTGRES_USER=app_user
POSTGRES_PASSWORD=<strong-random-password>
POSTGRES_DB=doctor_appt

JWT_ACCESS_SECRET=<32+ random chars>
JWT_REFRESH_SECRET=<different 32+ random chars>
FILE_SIGNING_SECRET=<different 32+ random chars>
PAYMENT_WEBHOOK_SECRET=<provider webhook secret>

PAYMENT_MODE=live
PAYMENT_KEY_ID=<live key>
PAYMENT_KEY_SECRET=<live secret>

STORAGE_DRIVER=s3
S3_ENDPOINT=<provider endpoint, if not AWS>
S3_REGION=<region>
S3_BUCKET=<private bucket>
S3_ACCESS_KEY=<key>
S3_SECRET_KEY=<secret>
S3_FORCE_PATH_STYLE=true|false

# Paid/scaled deployments: run migrations once in CI/preDeployCommand.
RUN_MIGRATIONS_ON_BOOT=false
```

Set SMTP values and any provider credentials used by the application. Do not
reuse development/demo secrets. See `backend/.env.example` and
`backend/src/config/env.ts` for the complete contract.

For the first super admin on a fresh database, pass
`SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD` (12+ characters), and optionally
`SUPER_ADMIN_FULL_NAME` to the one-time bootstrap command. Prefer passing them
to a single command instead of storing the password in `backend/.env`.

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

To include monitoring:

```sh
GRAFANA_ADMIN_PASSWORD='<strong-random-password>' \
  docker compose -f docker-compose.prod.yml --profile monitoring up -d
```

Prometheus scrapes every API replica discovered through Docker DNS and sends alerts to Alertmanager. Edit
`backend/monitoring/alertmanager.yml` to add a real receiver (email, Slack,
PagerDuty, or webhook); the default receiver keeps alerts visible in the
Alertmanager UI but does not deliver them. Grafana is provisioned with the
Prometheus datasource; add dashboards under
`backend/monitoring/grafana/provisioning/dashboards/`.

Prometheus, Alertmanager, and Grafana bind to `127.0.0.1:9090`, `:9093`, and
`:3000` respectively. Use an SSH tunnel or an authenticated reverse proxy; do
not expose the monitoring UIs publicly.

The one-shot `migrate` service runs `prisma migrate deploy` and then
`npm run db:seed:rbac` before the API containers start. The RBAC seed is
idempotent, safe to run on every deploy, and creates/updates only the
`SUPER_ADMIN`, `OPERATIONS`, and `FINANCE` roles and permission catalog. It does
not create demo patients, doctors, clinics, or other sample data.

Create the first super admin once:

```sh
cd backend
docker compose -f docker-compose.prod.yml run --rm \
  -e SUPER_ADMIN_EMAIL=admin@example.com \
  -e SUPER_ADMIN_PASSWORD='<12+ random chars>' \
  -e SUPER_ADMIN_FULL_NAME='Super Admin' \
  migrate
```

If the email already exists as a super admin, the password is left unchanged.
If it exists as any other role, the command fails instead of escalating it.

The full demo seed creates fixed demo accounts and sample clinics. It is for a
new demo/staging database only and refuses to run with `NODE_ENV=production`
unless `ALLOW_DEMO_SEED=true` is explicitly set:

```sh
cd backend
export DATABASE_URL="postgresql://..."
export NODE_ENV=development
npx prisma migrate deploy
npm run db:seed
```

Do not seed a real production database with demo accounts unless those accounts
are intended and their passwords have been changed.

### Rolling updates

Run migrations once, then replace the API service while Nginx routes traffic to
the healthy replicas:

```sh
cd backend
docker compose -f docker-compose.prod.yml run --rm migrate
docker compose -f docker-compose.prod.yml up -d --no-deps --build api
docker compose -f docker-compose.prod.yml up -d --no-deps --build worker
docker compose -f docker-compose.prod.yml up -d --no-deps --build nginx
```

Compose recreates the `api` service and Nginx only routes to replicas present
in Docker DNS, with passive failover when a replica is unhealthy. Compose is not
a rolling orchestrator, so expect a short gap while it replaces all replicas.
Verify `/health/ready` and a smoke-test booking flow after each step. Keep the
previous image tag available for rollback. For true zero-downtime and multi-node
failover, use a managed load balancer and an orchestrator.

### Scaling

- Scale API replicas up or down with Compose; Nginx re-resolves the `api` DNS
  name and Prometheus's DNS SD adds/removes scrape targets automatically:
  ```sh
  # one-off
  docker compose -f docker-compose.prod.yml up -d --scale api=4
  # persistent
  API_REPLICAS=4 docker compose -f docker-compose.prod.yml up -d
  ```
- Do not scale API replicas while uploads are on a host-local volume unless all
  replicas share that volume on the same host. Use S3/R2 for multi-node.
- Scale workers independently from API replicas (`--scale worker=2`); BullMQ
  hands each job to one worker. Keep queue concurrency within CPU, Redis,
  database, and provider rate limits.
- The connection budget in section 8 grows with every API replica; verify
  Postgres `max_connections` (or the pooler limit) before scaling.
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

`deploy/render.production.yaml` is a starting blueprint for this model: two web
instances, a dedicated worker, a shared environment group, a `preDeployCommand`
that runs migrations plus RBAC seeding (`RUN_MIGRATIONS_ON_BOOT=false`), and S3
uploads. It uses the direct Neon URL so pre-deploy migrations work without Prisma
`directUrl`; switch to a pooled app URL only after adding `directUrl` support
(or run migrations solely through the CI `migrate-production` job). Apply it as
a separate Render
Blueprint, replace the domain, and fill every `sync: false` value. Keep
`ENABLE_JOBS=false` on web instances and `true` only on the worker.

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
- [ ] Rate limits at the edge and in the app. The app limiter is Redis-backed
      when `REDIS_URL` is set, so replicas share counters; confirm
      `RATE_LIMIT_STORE` is not forced to `memory` in production.
- [ ] Client IP is derived from Netlify/Cloudflare/nginx headers; verify
      `TRUST_PROXY_HOPS` and that spoofed headers cannot bypass limits.
- [ ] The origin is not directly reachable from the internet, or it validates
      the CDN source (Cloudflare Tunnel/worker, a firewall, or Render inbound
      IP rules on Scale/Enterprise). Otherwise client-IP headers are spoofable.
- [ ] Containers run read-only where practical with dropped capabilities and
      `no-new-privileges`.
- [ ] Upload size/type validation, private buckets, signed URLs, and malware
      scanning if user files are accepted.
- [ ] Database and Redis are not publicly exposed; use private networking.
- [ ] Least-privilege database/object-storage credentials.
- [ ] Backups encrypted, restore tested, and retention defined.
- [ ] Medical/PII data handling, consent, retention, audit logging, and
      applicable legal/compliance requirements reviewed by the business.
- [ ] Remove or rotate demo accounts before public use.
- [ ] Dependency and container image scanning in CI.
- [ ] Alertmanager has a real receiver and a tested notification path.
- [ ] A content security policy is deferred because Razorpay/Jitsi may require
      third-party scripts/frames; add and test a CSP before enforcing it.

## 7. Reliability and operations

- **Health checks**: `/health/live` for process liveness and `/health/ready`
  for dependency readiness. Compose uses readiness for the API and worker; the
  edge container validates its Nginx config, while an external load balancer
  should probe `/health/ready` and stop sending traffic when readiness fails.
- **Graceful drain**: on SIGTERM the API marks itself unready, stops accepting
  new work, closes workers/Redis/Prisma, and exits within the shutdown timeout.
- **Migrations**: use `prisma migrate deploy` once per release, never
  `migrate dev` in production. Back up the database before destructive changes.
- **Backups**: use managed Postgres PITR where possible. For the self-hosted
  Compose stack, dump Postgres through the container and archive the uploads
  volume through an API container (or run the included scripts on a host that
  can reach the database/uploads path):
  ```sh
  docker compose -f docker-compose.prod.yml exec -T postgres \
    sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' > "backups/doctor_appt_$(date -u +%Y%m%dT%H%M%SZ).dump"
  docker compose -f docker-compose.prod.yml exec --index 1 -T api \
    tar -czf - -C /app/uploads . > "backups/uploads_$(date -u +%Y%m%dT%H%M%SZ).tar.gz"
  ```
  Test `restore-postgres.sh` regularly and keep backups off the Docker host.
- **Redis**: enable persistence/AOF and `noeviction`; monitor memory and queue
  depth. Losing Redis loses queued jobs.
- **Object storage**: enable versioning/lifecycle rules and restrict public
  access.
- **Observability**: scrape `/metrics` internally per API replica; ship logs to
  a central store; alert on 5xx rate, latency, readiness failures, queue depth,
  database connections, disk, and certificate expiry. The monitoring profile
  runs Prometheus, Alertmanager, and Grafana; configure a real Alertmanager
  receiver and add dashboards before relying on it.
- **Load testing**: run `.github/workflows/loadtest.yml` (k6) against a staging
  environment with realistic booking/search traffic. Free Render/Neon tiers are
  not valid capacity benchmarks.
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
worker as a starting point, so the default 2 replicas already reserve roughly
25 connections (plus migrations/admin) before headroom. That is not a universal
answer. Use a managed pooler
(PgBouncer/Prisma Accelerate/provider pooler) for larger deployments and verify
Prisma's pooling behavior. Load-test with realistic booking/search/upload
traffic before choosing replica counts and instance sizes.

## 9. CI/CD for production

The current workflow validates the app, builds/scans immutable images, validates
the read-only edge, optionally runs production migrations, deploys the free
demo, and runs live smoke tests. It still does not deploy the self-hosted stack
or roll replicas. A real production pipeline should:

1. Build and scan immutable images tagged with the commit SHA. GHCR push is
   implemented; Trivy is currently non-blocking until the baseline is clean.
2. Run backend/frontend tests and migrations in a staging database.
3. Run `prisma migrate deploy` once against production during a controlled
   release (`migrate-production` job, using `PROD_DATABASE_URL`).
4. Roll API replicas one at a time behind the load balancer.
5. Run smoke tests against the public URL (`smoke` job).
6. Keep the previous image tag for rollback; automate rollback on failed
   readiness/smoke checks.
7. Deploy the worker separately from the API (`RENDER_WORKER_DEPLOY_HOOK_URL`
   or the worker service in `deploy/render.production.yaml`).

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
- Alertmanager ships with a placeholder receiver and Grafana ships with only a
  Prometheus datasource, not a dashboard. Configure both before relying on
  paging or visual dashboards.
- Sentry/OpenTelemetry and automated backup timers are not included as running
  services.
- CI does not deploy the self-hosted stack; it validates/builds images and
  deploys the free demo. Trivy findings are currently non-blocking.
- A k6 workflow exists, but no staging capacity benchmark has been completed;
  treat free-tier results as smoke tests, not capacity data.
- The free demo trusts `X-NF-Client-Connection-IP` to recover the visitor IP
  behind Netlify. A direct request to the public Render URL can spoof that
  header, so the demo must not handle real data; restrict the production origin
  as described in the security checklist.
- CSP is intentionally not enforced because of third-party payment/video
  integrations.

Production readiness is an operational state, not just a Docker Compose file.
Complete the checklist above for the chosen hosting model before handling real
patient or payment data.
