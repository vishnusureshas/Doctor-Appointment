# Free deployment + CI/CD

This repo is pre-wired for this stack:

| Piece | Provider | Free tier |
| --- | --- | --- |
| Backend API | Render Web Service | 750 instance hours/month, sleeps after 15 min idle |
| Postgres | Neon | Permanent free plan, 1 GB storage |
| Redis / BullMQ | Upstash Redis (external) | Free tier; use Render Key Value if your account has a free instance |
| Frontend | Netlify | 300 credits/month, global CDN |
| File uploads | Local disk by default | **Ephemeral** — configure S3/R2 for persistence |
| CI/CD | GitHub Actions | Free for public repos / included minutes for private |

The frontend calls `/api/v1/*` on its own Netlify origin. Netlify proxies that path
to Render. This keeps the `refresh_token` cookie first-party (`SameSite=Lax`),
which is important because `api.onrender.com` and `netlify.app` are different sites.

> These free tiers are for demos/hobby use. Render explicitly says not to use
> free instances for production, and free services sleep and have ephemeral disks.
> See the limitations at the end before using real patient/payment data.
>
> For a real production topology (Nginx reverse proxy/load balancer, two API
> replicas, separate workers, managed Postgres/Redis, object storage, backups and
> monitoring), see [PRODUCTION.md](PRODUCTION.md).

---

## 1. Push the repo to GitHub

If you are starting from a fresh copy without Git history, initialize it:

```powershell
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```

The new root `.gitignore` excludes `backend/.env`, the root `.env`, build output,
uploads, and logs. Do not commit real secrets.

---

## 2. Create the Postgres database (Neon)

1. Create a Neon project in the Singapore region (`aws-ap-southeast-1`).
2. Copy the **direct** connection string (the host without `-pooler`).
3. Keep `?sslmode=require` in the URL.

Prisma migrations are safer over the direct connection. The Render service runs
single-instance, so a direct connection is fine on the free plan.

---

## 3. Deploy the backend (Render)

1. In Render: **New → Blueprint**, connect the GitHub repo, and apply
   `render.yaml`.
2. Fill the prompted environment variables:
   - `DATABASE_URL` — the Neon direct URL.
   - `REDIS_URL` — an external Redis URL such as Upstash (`rediss://...`).
     Render allows only one free Key Value per account; use the internal URL if
     you already have one available.
   - `CORS_ORIGINS` — your Netlify URL, e.g. `https://doctor-appointment-web.netlify.app`
     (you can update this after creating the Netlify site).
   - `APP_URL` — the same Netlify URL.
   Use exact HTTPS origins without a trailing slash. Production boot rejects
   localhost/non-HTTPS CORS values and non-HTTPS `APP_URL`.
3. `render.yaml` starts in `PAYMENT_MODE=test_sandbox` so the demo works without
   live gateway keys. Set `PAYMENT_MODE=live` plus the real `PAYMENT_KEY_ID` /
   `PAYMENT_KEY_SECRET` / `PAYMENT_WEBHOOK_SECRET` before accepting real money.
4. Render creates the `doctor-appointment-api` web service (`plan: free`) and
   generates `JWT_*` plus `FILE_SIGNING_SECRET`. Keep the file-signing secret
   distinct from the JWT secrets and rotate it only with a planned file-link
   invalidation.
5. The free demo's start command applies migrations automatically while
   `RUN_MIGRATIONS_ON_BOOT=true`:
   `npx prisma migrate deploy && npm start`. On a paid/scaled service set it to
   `false` and run migrations once with `preDeployCommand` or the CI
   `migrate-production` job.
6. Copy the service URL, e.g. `https://doctor-appointment-api-kxfy.onrender.com`.
   The exact hostname may include a random suffix; use the value Render shows.

`autoDeployTrigger` is intentionally `off`; deploys are triggered by GitHub
Actions only after CI passes. For a paid 2+ instance setup with a dedicated
worker and S3 uploads, use [`deploy/render.production.yaml`](deploy/render.production.yaml)
instead of the free demo blueprint.

### Seed demo data once

Run the seed from your machine against Neon (simplest; no Render shell needed):

```powershell
cd backend
$env:DATABASE_URL = "postgresql://<user>:<password>@<direct-neon-host>/<db>?sslmode=require"
npx prisma migrate deploy
npm run db:seed
```

This creates the demo clinics, schedules, and the demo accounts:

| Role | Email | Password |
| --- | --- | --- |
| Super Admin | `superadmin@example.com` | `ChangeMe123!` |
| Doctor | `doctor@example.com` | `Doctor123!` |
| Patient | `patient@example.com` | `Patient123!` |

**Change or delete these before making the app public.** They are well-known
credentials.

---

## 4. Deploy the frontend (Netlify)

`netlify.toml` contains the build command, SPA fallback, and the API proxy.
Change the proxy host if your Render service name is not
`doctor-appointment-api`:

```toml
[[redirects]]
  from = "/api/*"
  to = "https://<your-render-service>.onrender.com/api/:splat"
  status = 200
  force = true
```

Create the Netlify site and token:

1. Install/login once:
   ```powershell
   npx netlify-cli login
   npx netlify-cli sites:create --name doctor-appointment-web
   ```
   Note the **Site ID** in the output (also under Site configuration → General).
2. Create a personal access token:
   **Netlify → User settings → Applications → Personal access tokens**.
3. Do not also connect the repo to Netlify Git builds; the GitHub Action deploys
   the already-tested `frontend/dist` artifact. This avoids double deploys.

Set `VITE_API_URL=/api/v1` in Netlify only if you ever switch to Netlify's own
Git builds. The committed `netlify.toml` and the GitHub Action already set it.

---

## 5. Add GitHub Actions secrets

Repository → Settings → Secrets and variables → Actions:

| Secret | Where to get it |
| --- | --- |
| `RENDER_DEPLOY_HOOK_URL` | Render web service → Settings → Deploy Hook |
| `RENDER_WORKER_DEPLOY_HOOK_URL` | Optional: Render worker → Settings → Deploy Hook |
| `PROD_DATABASE_URL` | Optional: Neon **direct** URL for the `migrate-production` job |
| `NETLIFY_AUTH_TOKEN` | Netlify personal access token |
| `NETLIFY_SITE_ID` | Netlify site ID |

Optional repository **variables** for the live smoke job: `SMOKE_BASE_URL`,
`SMOKE_EMAIL`, `SMOKE_PASSWORD`. If unset, the workflow uses the free-demo URL
and demo patient credentials. Add them under Settings → Secrets and variables →
Actions → Variables.

If `RENDER_DEPLOY_HOOK_URL` is missing, the deploy job warns and skips instead
of failing the whole workflow. No backend secrets belong in GitHub; they live
in Render.

---

## 6. CI/CD flow

Workflow: `.github/workflows/ci.yml`

On every push/PR:

- Backend: `npm ci`, Prisma generate, typecheck, tests, build, migrations, and
  a production-dependency audit.
- Security: Gitleaks scans the repository for committed secrets.
- Docker: builds runtime + migration + edge images, scans the runtime image with
  Trivy, validates Nginx, starts the edge read-only with dropped capabilities,
  applies migrations, boots the API container, and polls `/health/ready`.
- Images are pushed to GHCR on `main` after the checks pass.
- Frontend: `npm ci`, lint, tests, build, and upload `frontend/dist`.

On push to `main`, after the checks pass:

- `migrate-production` runs `prisma migrate deploy` when `PROD_DATABASE_URL` is
  configured; otherwise it warns and skips.
- `deploy-backend` POSTs to the Render deploy hook(s) with the exact commit SHA.
- `deploy-frontend` downloads the tested artifact and deploys it with Netlify CLI.
- `smoke` waits for Render readiness, runs `npm run smoke:live`, and checks the
  Netlify API proxy.

If a deploy secret is missing, the job warns and skips rather than failing the
whole workflow. `.github/workflows/keepalive.yml` runs every 10 minutes; the
manual `.github/workflows/loadtest.yml` runs k6 against a chosen API URL.

### Manual load test

Run the **Load test** workflow from GitHub Actions, or locally with k6:

```powershell
k6 run -e BASE_URL=https://doctor-appointment-api-kxfy.onrender.com `
  -e VUS=20 -e DURATION=2m backend/loadtest/k6-booking.js
```

Set `EMAIL`/`PASSWORD` to include the login path. Use a staging/paid service for
meaningful capacity numbers; free Render/Neon tiers are smoke-test targets.

---

## 7. Keep Render awake (recommended)

Render free spins down after 15 minutes without traffic and takes about a minute
to wake. Netlify's proxy has a ~26 second timeout, so a cold backend can make the
first API call fail.

The repo includes `.github/workflows/keepalive.yml`, which runs every 10 minutes
and warms both the Render health endpoint and the Netlify API proxy. Keep an
external monitor (UptimeRobot, cron-job.org, etc.) as a backup:

- URL: `https://<your-render-service>.onrender.com/health`
- Interval: every 10 minutes

One always-awake free service fits inside the 750 instance hours/month allowance
(a month is about 730–744 hours). Do not run a second always-on free service.

---

## 8. Persistent uploads (optional but recommended)

Render's filesystem is ephemeral: uploaded medical records/documents disappear on
restart or spin-down. Use an S3-compatible bucket such as Cloudflare R2 or
Backblaze B2.

In Render, add:

```text
STORAGE_DRIVER=s3
S3_BUCKET=<bucket>
S3_REGION=auto
S3_ACCESS_KEY=<key>
S3_SECRET_KEY=<secret>
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_FORCE_PATH_STYLE=true
S3_SERVER_SIDE_ENCRYPTION=none
S3_SIGNED_URL_TTL_SECONDS=300
```

If your provider supports SSE, use `AES256` instead of `none`. In S3 mode the
API returns a short-lived provider presigned URL (opened directly from the
bucket); only local-disk mode returns a relative `/api/v1/files/...` URL that
goes through the Netlify proxy.

---

## 9. Post-deploy checklist

```powershell
# 1. Backend is awake and the DB is reachable
Invoke-RestMethod https://<your-render-service>.onrender.com/health/ready

# 2. Frontend loads
Invoke-WebRequest https://<your-site>.netlify.app -UseBasicParsing

# 3. API proxy works
Invoke-RestMethod https://<your-site>.netlify.app/api/v1/clinics

# 4. Login + refresh cookie works in a browser
#    Log in, reload the page, and confirm the session survives.
```

Then verify:

- Admin login and admin pages (no 429 with the updated limiter).
- Patient booking: doctor → clinic → slot → payment sandbox.
- Doctor: clinic assignment and schedule.
- Uploads, if S3/R2 is configured.

---

## Troubleshooting

**Cookies / session not restored after reload**
Keep `VITE_API_URL=/api/v1` so requests are same-origin through Netlify. Using
the Render URL directly makes the refresh cookie third-party and Safari/Chrome
may block it.

**First request times out after idle**
The backend was asleep. Add the 10-minute keep-alive monitor. Netlify proxies
time out before Render's ~1-minute cold start completes.

**Unexpected 429s after going live**
The API resolves the client IP from `X-NF-Client-Connection-IP`,
`CF-Connecting-IP`, or `X-Real-IP` before falling back to `req.ip`. If you add
another proxy, raise `TRUST_PROXY_HOPS` one hop at a time (it is `1` in
`render.yaml`). Rate-limit counters are shared through Redis when `REDIS_URL` is
set; verify Redis is reachable and `RATE_LIMIT_STORE` is not forced to `memory`.
The production auth limiter allows 10 attempts per 15 minutes per IP; the admin
limiter allows 600 per 15 minutes. This free demo trusts the Netlify client-IP
header, so do not expose real data here: a direct request to the Render URL can
spoof that header. Restrict the origin (CDN/tunnel/firewall) in production.

**Prisma migration errors on Neon**
Use the direct (non-pooled) Neon URL for `prisma migrate deploy`. If you switch
to the pooled URL, keep a separate direct URL for migrations.

**Uploads disappear after a restart**
Configure S3/R2 as shown above; local disk is ephemeral on Render.

**Email notifications are not delivered**
Render free web services cannot use SMTP ports 25/465/587. In-app notifications
still work. Use an HTTP email API or a paid Render instance for email.

**Free-tier limits**
- Render free web service: 512 MB RAM, sleeps, ephemeral disk, no free worker/cron.
- Upstash free / Render Key Value: small memory caps; queued jobs can be lost
  on restart. Keep `ENABLE_JOBS=false` on the free demo.
- Neon free: 1 GB storage, 100 CU-hours/project/month, scales to zero.
- Netlify free: 300 credits/month; a production deploy is 15 credits, and API
  proxy traffic counts as web requests/bandwidth.
- Vercel Hobby is **not** suitable here if the app is commercial (its terms
  restrict Hobby to personal/non-commercial use).

For real production, move the backend to a paid always-on instance with a
separate worker, use a paid Postgres, paid Redis, object storage, and a custom
domain (e.g. `app.example.com` + `api.example.com`). The current code supports
that without changes; only environment variables and the proxy target change.
