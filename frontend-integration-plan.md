# Doctor Appointment System — Frontend Integration Plan

> **Scope:** Step-by-step frontend plan derived from `doctor-appointment-system-complete-documentation.md` (§43–§45 pages, §111 frontend security) and the completed backend in `backend-integration-guide.md` (every endpoint listed here is **live and tested** — 109/109 backend tests green, including Phase 2 **Multiple Clinics** §53).
>
> **Stack (mandated):** React (plain **JavaScript**, JSX) · **Tailwind CSS** · **Redux Toolkit** (slices + **RTK Query**)
>
> **Companions:** Vite · React Router v6 · React Hook Form + Zod (form validation) · fetch (via RTK Query `fetchBaseQuery`) · Recharts (dashboards) · react-hot-toast
>
> **Architecture:** every request goes through RTK Query → unwrap the backend envelope → render. No secrets in the bundle (§111), role-based UI is **cosmetic only** — the backend re-checks every permission.

---

## Table of Contents

1. [Tech Stack & Conventions](#1-tech-stack--conventions)
2. [Project Setup & Folder Structure](#2-project-setup--folder-structure)
3. [Environment Configuration](#3-environment-configuration)
4. [Tailwind Design System](#4-tailwind-design-system)
5. [App Shell, Routing & Guards](#5-app-shell-routing--guards)
6. [Redux Store Architecture (RTK Query)](#6-redux-store-architecture-rtk-query)
7. [Authentication Flow](#7-authentication-flow)
8. [API Response Conventions & Error Handling](#8-api-response-conventions--error-handling)
9. [API Integration Map (all endpoints)](#9-api-integration-map-all-endpoints)
10. [Feature Modules — Public & Patient](#10-feature-modules--public--patient)
11. [Feature Modules — Doctor](#11-feature-modules--doctor)
12. [Feature Modules — Admin](#12-feature-modules--admin)
13. [Payments Integration](#13-payments-integration)
14. [Notifications & Live Data](#14-notifications--live-data)
15. [Security Rules (doc §111)](#15-security-rules-doc-111)
16. [Testing, Lint & CI](#16-testing-lint--ci)
17. [Build & Deploy](#17-build--deploy)
18. [Integration Order & Test Checklist](#18-integration-order--test-checklist)

---

## 1. Tech Stack & Conventions

```text
React 18 (JavaScript / JSX — no TypeScript)
Vite 5 (dev server + build)
React Router v6 (data routers, loader-free — RTK Query owns data)
Redux Toolkit 2.x  -> configureStore + createApi (RTK Query)
Tailwind CSS 3.x   (design tokens in tailwind.config.js)
react-hook-form + zod (forms; resolver: @hookform/resolvers)
react-hot-toast     (toast feedback keyed by backend `code`)
Recharts            (doctor/admin charts)
Vitest + @testing-library/react + MSW (tests)
```

**Conventions**

- All API calls through RTK Query hooks — never raw `fetch` in components.
- Every response uses the backend envelope; a shared `unwrap` helper returns `data` only.
- Money renders from **minor units** (`(amount/100).toFixed(2)`) — never recompute prices.
- Dates render in the browser timezone. Availability slots are bare `HH:mm` strings in the schedule timezone. Legacy availability uses each `DoctorAvailability` row's timezone; **clinic availability** (`clinicId` supplied) uses that clinic's `timezone`. Appointment records always carry the resolved `timezone` (plus optional `clinic` context) — use it on details/receipts.
- Roles: `PATIENT | DOCTOR | ADMIN | SUPER_ADMIN` — from `/auth` login only, never hard-coded.

---

## 2. Project Setup & Folder Structure

### Step 2.1 — Initialize

```bash
npm create vite@latest frontend -- --template react
cd frontend
npm install
npm install @reduxjs/toolkit react-redux react-router-dom
npm install react-hook-form zod @hookform/resolvers
npm install react-hot-toast recharts
npm install -D tailwindcss postcss autoprefixer prettier eslint
npx tailwindcss init -p
```

### Step 2.2 — Folder structure

```text
frontend/
├── public/
├── src/
│   ├── app/                 # store.js, hooks.js, router.jsx, RootLayout.jsx
│   ├── api/                 # RTK Query endpoints (split by domain)
│   │   ├── baseQuery.js     # fetchBaseQuery + silent-refresh wrapper
│   │   ├── authApi.js
│   │   ├── doctorsApi.js
│   │   ├── appointmentsApi.js
│   │   ├── paymentsApi.js
│   │   ├── healthcareApi.js  # prescriptions, records, reviews, complaints
│   │   ├── notificationsApi.js
│   │   ├── scheduleApi.js   # doctor availability/leaves/blocks
│   │   ├── clinicsApi.js    # public clinics + doctor/admin clinic management (§53)
│   │   ├── adminApi.js
│   │   └── fileApi.js
│   ├── features/            # Redux slices + UI per domain
│   │   ├── auth/            # authSlice.js (session state)
│   │   ├── ui/              # uiSlice.js (sidebar, modals, theme)
│   │   ├── booking/         # bookingSlice.js (selected slot, hold countdown)
│   │   └── <domain>/        # pages + components, one folder per domain
│   ├── components/          # shared UI (Button, Input, Table, Modal, ...)
│   ├── layouts/             # PublicLayout, PatientLayout, DoctorLayout, AdminLayout
│   ├── guards/              # RequireAuth.jsx, RequireRole.jsx
│   ├── utils/               # format.js (money/date), envelope.js, errors.js
│   ├── validations/         # zod schemas shared by forms
│   └── main.jsx
├── tests/                   # vitest + MSW handlers
├── tailwind.config.js
├── vite.config.js
└── .env / .env.example
```

---

## 3. Environment Configuration

```env
# .env.example (Vite exposes only VITE_* to the bundle)
VITE_API_URL=http://localhost:4000/api/v1
VITE_APP_NAME=Doctor Appointments
# Public gateway key ONLY (safe to expose); secrets stay server-side (§111)
VITE_RAZORPAY_KEY_ID=
```

`src/api/baseQuery.js` builds URLs as `${import.meta.env.VITE_API_URL}/…`. Never put `PAYMENT_KEY_SECRET`, JWT secrets, or SMTP credentials anywhere in `VITE_*` vars.

---

## 4. Tailwind Design System

### Step 4.1 — `tailwind.config.js`

```js
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: { 50: '#eef6ff', 500: '#2f6fed', 600: '#255ed1', 700: '#1d4aa8' },
        surface: { DEFAULT: '#ffffff', muted: '#f8fafc', border: '#e2e8f0' },
      },
      boxShadow: { card: '0 1px 3px rgba(15,23,42,.08)' },
    },
  },
  plugins: [],
};
```

### Step 4.2 — Primitives (`src/components/`)

Build once, reuse everywhere — every primitive forwards `className` and mirrors backend states:

| Component | Notes |
|---|---|
| `Button.jsx` | variants `primary/secondary/danger/ghost`, `loading` spinner state |
| `Input.jsx`, `Select.jsx`, `Textarea.jsx` | label + error slot driven by RHF `fieldState.error` |
| `Card.jsx`, `StatCard.jsx` | dashboards (doc §46/§47 metric cards) |
| `Table.jsx` | head/rows/empty-state; pairs with `Pagination.jsx` |
| `Pagination.jsx` | mirrors `{ pagination: { page, limit, total, totalPages } }` |
| `Modal.jsx`, `ConfirmDialog.jsx` | destructive actions (cancel/refund/suspend) |
| `Badge.jsx` | `status` map for appointment/payment/refund/verification states |
| `SlotPicker.jsx` | booking grid (§10.2), disabled + countdown chip for the 10-min hold |
| `EmptyState.jsx`, `ErrorState.jsx` | renders backend `message` + retry |

Status badge map (backend enums → UI):

```js
// src/components/badgeMap.js
export const STATUS_TONE = {
  PENDING_PAYMENT: 'amber', CONFIRMED: 'green', COMPLETED: 'slate',
  CANCELLED_BY_PATIENT: 'red', CANCELLED_BY_DOCTOR: 'red',
  RESCHEDULED: 'blue', NO_SHOW: 'red', EXPIRED: 'slate',
  PENDING: 'amber', VERIFIED: 'green', REJECTED: 'red', SUSPENDED: 'red',
  CREATED: 'amber', SUCCESS: 'green', FAILED: 'red',
  REFUND_PENDING: 'amber', REFUNDED: 'green', PARTIALLY_REFUNDED: 'amber',
  VISIBLE: 'green', HIDDEN: 'slate', REPORTED: 'amber', REMOVED: 'slate',
  OPEN: 'amber', IN_PROGRESS: 'blue', RESOLVED: 'green',
};
```

---

## 5. App Shell, Routing & Guards

Route trees follow **doc §43/§44/§45 exactly**; each branch is wrapped by its layout + guards.

### Step 5.1 — Guards

```jsx
// src/guards/RequireAuth.jsx
import { useSelector } from 'react-redux';
import { Navigate, Outlet, useLocation } from 'react-router-dom';

export default function RequireAuth({ roles }) {
  const { status, user } = useSelector((s) => s.auth); // 'booting' | 'guest' | 'authenticated'
  const location = useLocation();
  if (status === 'booting') return <FullPageLoader />;
  if (status === 'guest') return <Navigate to="/login" state={{ from: location }} replace />;
  if (roles && !roles.includes(user?.role)) return <Navigate to="/403" replace />;
  return <Outlet />;
}
```

> Role gating here only hides UI. Every admin API still requires its `requirePermission` server-side (§14.3 backend) — a patient poking `/admin/users` gets 403 regardless.

### Step 5.2 — Route table (doc §43–§45 → paths → guards)

```text
PUBLIC (PublicLayout)
  /                          Home + search hero
  /doctors                   Doctor search (§39 filters + pagination)
  /doctors/:id               Doctor profile (+ tabs: About / Availability / Reviews)
  /clinics                   optional clinic/location directory (§53, GET /clinics)
  /clinics/:id               optional clinic detail + its doctors (§53, GET /clinics/:id)
  /login  /register  /forgot-password  /reset-password  /verify-email
  /cms/:slug                 Static pages from CMS (privacy, terms)
  /status                    optional maintenance page (banner already polls GET /status; §45.3)

PATIENT (PatientLayout, RequireAuth [PATIENT])            doc §43
  /patient                   Dashboard (cards)
  /patient/booking/:doctorId Booking (slots → confirm)
  /patient/payment/:paymentId  Payment checkout
  /patient/booking-success/:appointmentId
  /patient/appointments      My Appointments (filters by status)
  /patient/appointments/:id  Details (cancel / reschedule / join)
  /patient/records           Medical Records (upload + view signed URLs)
  /patient/prescriptions     Prescriptions (detail + download)
  /patient/notifications     Notifications (read / read-all)
  /patient/complaints        Complaints (create + list + detail)
  /patient/profile           Profile + Settings

DOCTOR (DoctorLayout, RequireAuth [DOCTOR])               doc §44
  /doctor                    Dashboard (+ charts §47.1)
  /doctor/profile            Profile edit
  /doctor/verification       Registration #, documents, submit (§17.1)
  /doctor/appointments       List + detail (complete / no-show / session)
  /doctor/availability       Weekly schedule CRUD (§18.1)
  /doctor/clinics            Clinics/locations + per-clinic schedule (§53)
  /doctor/leaves             Leaves (§18.2 — AUTO_FLAG conflict toast)
  /doctor/blocked-slots      Blocked slots (§18.3)
  /doctor/patients           Patients from appointments/records
  /doctor/consultation/:id   Video consult (join window)
  /doctor/prescriptions      Create/edit/publish (§25)
  /doctor/earnings           Earnings + transactions + payouts
  /doctor/reviews            Reviews + replies
  /doctor/notifications      Notifications
  /doctor/settings           Settings

ADMIN (AdminLayout, RequireAuth [ADMIN, SUPER_ADMIN])     doc §45
  /admin                     Dashboard (range picker §46)
  /admin/users               Users (tabs: patients/doctors/suspended)
  /admin/admin-users         Admin staff CRUD (§49, admins.*)
  /admin/doctors             Verification queue (tabs: PENDING/VERIFIED/REJECTED/SUSPENDED via `?verificationStatus=`)
  /admin/specializations     CRUD
  /admin/clinics             Clinics/locations CRUD + doctor assignment (§53)
  /admin/appointments        List + cancel + reschedule
  /admin/payments            List + refund action
  /admin/refunds             List + retry (§49)
  /admin/payouts             Payout runs (§30)
  /admin/reviews             Moderation
  /admin/complaints          Assign / resolve
  /admin/coupons             CRUD
  /admin/reports             Summary + export (sync CSV or 202 queued → notification)
  /admin/cms                 Pages CRUD + publish
  /admin/settings            Critical settings (audited)
  /admin/audit-logs          Append-only viewer
  /admin/notifications       Admin notifications (export-ready links)
```

`router.jsx` assembles this with `<Route element={<RequireAuth roles={['PATIENT']}>}>…` nesting; a top-level `ErrorBoundary` + `NotFound` (404) page closes the tree.

---

## 6. Redux Store Architecture (RTK Query)

### Step 6.1 — `src/app/store.js`

```js
import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import authReducer from '../features/auth/authSlice';
import uiReducer from '../features/ui/uiSlice';
import bookingReducer from '../features/booking/bookingSlice';
import { api } from '../api/baseQuery';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    ui: uiReducer,
    booking: bookingReducer,
    [api.reducerPath]: api.reducer,
  },
  middleware: (gDM) => gDM().concat(api.middleware),
});
setupListeners(store.dispatch);
```

### Step 6.2 — One core API, domain endpoint files inject into it

```js
// src/api/baseQuery.js
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { setSession, clearSession } from '../features/auth/authSlice';

const rawBase = fetchBaseQuery({
  baseUrl: import.meta.env.VITE_API_URL,
  credentials: 'include',           // refresh_token httpOnly cookie (§13 backend)
  prepareHeaders: (headers, { getState }) => {
    const token = getState().auth.accessToken;   // memory-only (§111)
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return headers;
  },
});

// Single-flight refresh: concurrent 401s share ONE POST /auth/refresh, then
// each original request retries once.
let refreshPromise = null;
const runRefresh = (api, extraOptions) => {
  if (!refreshPromise) {
    refreshPromise = rawBase({ url: '/auth/refresh', method: 'POST' }, api, extraOptions)
      .finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
};

const baseQueryWithReauth = async (args, api, extraOptions) => {
  let result = await rawBase(args, api, extraOptions);
  const url = typeof args === 'string' ? args : args?.url ?? '';
  if (result.error?.status === 401 && !url.includes('/auth/refresh')) {
    const refresh = await runRefresh(api, extraOptions);
    // A guest boot returns 200 with { accessToken: null } — only a non-null
    // token is an authenticated session.
    if (refresh.data?.success && refresh.data.data?.accessToken) {
      api.dispatch(setSession(refresh.data.data)); // { accessToken }
      result = await rawBase(args, api, extraOptions);
    } else {
      api.dispatch(clearSession());
    }
  }
  return result;
};

export const api = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: [
    'Doctor', 'DoctorList', 'Slot', 'Appointment', 'Payment', 'Refund',
    'Prescription', 'Record', 'Review', 'Complaint', 'Notification',
    'Schedule', 'Earning', 'User', 'AdminUser', 'Coupon', 'Specialization',
    'Clinic', 'Report', 'Cms', 'Settings', 'Audit', 'Dashboard',
  ],
  endpoints: () => ({}), // domain files injectEndpoints
});
```

### Step 6.3 — Endpoint file pattern

```js
// src/api/appointmentsApi.js
import { api } from './baseQuery';

export const appointmentsApi = api.injectEndpoints({
  endpoints: (b) => ({
    listAppointments: b.query({ query: (p = {}) => ({ url: '/appointments', params: p }),
      providesTags: (r) => [{ type: 'Appointment', id: 'LIST' },
                            ...(r?.data ?? []).map(({ id }) => ({ type: 'Appointment', id }))] }),
    getAppointment: b.query({ query: (id) => `/appointments/${id}`, providesTags: (_r, _e, id) => [{ type: 'Appointment', id }] }),
    createAppointment: b.mutation({ query: (body) => ({ url: '/appointments', method: 'POST', body }),
      invalidatesTags: [{ type: 'Slot' }, { type: 'Appointment', id: 'LIST' }] }),
    cancelAppointment: b.mutation({ query: ({ id, ...body }) => ({ url: `/appointments/${id}/cancel`, method: 'POST', body }),
      invalidatesTags: (_r, _e, { id }) => [{ type: 'Appointment', id }, { type: 'Appointment', id: 'LIST' }, { type: 'Slot' }] }),
    rescheduleAppointment: b.mutation({ query: ({ id, ...body }) => ({ url: `/appointments/${id}/reschedule`, method: 'POST', body }),
      invalidatesTags: (_r, _e, { id }) => [{ type: 'Appointment', id }, { type: 'Appointment', id: 'LIST' }, { type: 'Slot' }] }),
    completeAppointment: b.mutation({ query: ({ id, ...body }) => ({ url: `/appointments/${id}/complete`, method: 'POST', body }),
      invalidatesTags: (_r, _e, { id }) => [{ type: 'Appointment', id }, { type: 'Appointment', id: 'LIST' }] }),
    noShow: b.mutation({ query: ({ id }) => ({ url: `/appointments/${id}/no-show`, method: 'POST' }),
      invalidatesTags: (_r, _e, { id }) => [{ type: 'Appointment', id }] }),
  }),
});
```

**Tag discipline (the whole cache story):** every list `providesTags`, every mutation `invalidatesTags` — no manual cache patching, no refetch storms.

### Step 6.4 — Non-RTK state (deliberately small)

| Slice | Why not RTK Query |
|---|---|
| `auth` | `accessToken` (memory), `status`, `user {id,role}` — needed by baseQuery itself |
| `booking` | selected date/slot, hold countdown ticker between pages |
| `ui` | sidebar, active modal, toast config |

---

## 7. Authentication Flow

### Step 7.1 — Sequence

```text
Boot:   dispatch(refreshOnBoot()) -> POST /auth/refresh (httpOnly cookie)
          200 {accessToken}     -> setSession -> status 'authenticated'
          200 {accessToken:null} -> status 'guest' (guest boot is *not* a 401;
                                   skip the call when the `session_hint` cookie is absent)
Login:  POST /auth/login {email,password}
          -> 200 {accessToken, user} + Set-Cookie refresh_token/session_hint -> setSession -> navigate(from ?? role home)
          -> 401 INVALID_CREDENTIALS | 403 ACCOUNT_SUSPENDED -> toast(message)
Logout: POST /auth/logout -> clearSession -> /login   (both cookies cleared server-side)
401s:   baseQueryWithReauth silently refreshes once, then gives up -> /login
```

### Step 7.2 — authSlice

```js
// src/features/auth/authSlice.js
const initial = { status: 'booting', accessToken: null, user: null };
const authSlice = createSlice({
  name: 'auth',
  initialState: initial,
  reducers: {
    setSession: (s, { payload }) => {
      s.accessToken = payload.accessToken;
      s.user = payload.user ?? s.user;
      s.status = 'authenticated';
    },
    setUser: (s, { payload }) => { s.user = { ...s.user, ...payload }; },
    clearSession: (s) => { s.status = 'guest'; s.accessToken = null; s.user = null; },
    bootDone: (s) => { if (s.status === 'booting') s.status = 'guest'; },
  },
});
```

- **Access token lives in memory only** (Redux) — never `localStorage` (§111: XSS cannot read it).
- **Refresh token is an httpOnly cookie** scoped to `/api/v1/auth` by the backend — JS never sees it.
- Role home mapping: `PATIENT → /patient`, `DOCTOR → /doctor`, `ADMIN|SUPER_ADMIN → /admin`.
- Register/verify/forgot/reset pages are unauthenticated forms; `verify-email?token=` posts `{ token }` to `/auth/verify-email`.

---

## 8. API Response Conventions & Error Handling

### Step 8.1 — Envelope helpers

```js
// src/utils/envelope.js
export const unwrap = (res) => res?.data ?? null;                 // single item
export const unwrapList = (res) => ({
  items: res?.data ?? [],
  pagination: res?.pagination ?? { page: 1, limit: 20, total: 0, totalPages: 0 },
});
```

Shapes (exact, from the backend):

```jsonc
// success
{ "success": true, "message": "Appointment confirmed", "data": { … } }
// paginated list
{ "success": true, "data": [ … ], "pagination": { "page": 1, "limit": 20, "total": 41, "totalPages": 3 } }
// failure
{ "success": false, "message": "Selected slot is no longer available",
  "code": "SLOT_UNAVAILABLE", "errors": [{ "path": ["startTime"], "message": "…" }] }
```

### Step 8.2 — Central error mapper → toasts / field errors

```js
// src/utils/errors.js
import toast from 'react-hot-toast';

export function handleApiError(error, { setFieldErrors } = {}) {
  const code = error?.code ?? 'INTERNAL_ERROR';
  if (Array.isArray(error?.errors) && setFieldErrors) {
    for (const e of error.errors) setFieldErrors(e.path?.join('.') ?? '_', e.message);
  }
  const TOAST = {
    SLOT_UNAVAILABLE: 'That slot was just taken — pick another.',
    INVALID_STATUS_TRANSITION: 'That action is not allowed in the current status.',
    LEAVE_CONFLICT: 'Leave overlaps existing appointments.',
    COUPON_INVALID: 'Coupon code is not valid.', COUPON_EXPIRED: 'Coupon expired.',
    COUPON_EXHAUSTED: 'Coupon usage limit reached.', COUPON_USER_LIMIT: 'You already used this coupon.',
    CANCELLATION_NOT_ALLOWED: 'Too late to cancel — see policy.',
    JOIN_WINDOW_CLOSED: 'The consultation room opens 10 minutes before the slot.',
    MAINTENANCE_MODE: 'We are under maintenance — try again shortly.',
    ALREADY_PUBLISHED: 'Published prescriptions cannot be edited.',
    ALREADY_VERIFIED: 'Doctor is already verified.',
    REVIEW_LOCKED: 'This review can no longer be edited.',
    REVIEW_NOT_ELIGIBLE: 'Only completed appointments can be reviewed.',
    AVAILABILITY_CONFLICT: 'This window overlaps an existing availability row.',
    BLOCK_CONFLICT: 'This block overlaps an existing blocked window.',
    PAYOUT_CURRENCY_MISMATCH: 'Earnings use multiple currencies; run payouts per currency.',
    NOT_YET_NO_SHOW: 'No-show can only be marked after the slot ends.',
    CONSULTATION_TYPE_UNSUPPORTED: 'This doctor does not offer that consultation type.',
    CLINIC_INACTIVE: 'This clinic is no longer accepting bookings.',
    CLINIC_NOT_ASSIGNED: 'This doctor does not practise at the selected clinic.',
    NOT_VIDEO_APPOINTMENT: 'This appointment is not a video consultation.',
    PAYMENT_FAILED: 'Payment failed — please try again.',
    REFUND_FAILED: 'Refund failed — retry from the admin panel.',
  };
  toast.error(TOAST[code] ?? error?.message ?? 'Something went wrong');
  return code;
}
```

HTTP ↔ behavior map:

| Status | Code examples | UI behavior |
|---|---|---|
| 401 | `INVALID_CREDENTIALS` | inline form error (login) / silent refresh elsewhere |
| 403 | `FORBIDDEN`, `ACCOUNT_SUSPENDED`, `DOCTOR_NOT_VERIFIED` | 403 page or banner |
| 404 | `NOT_FOUND` | not-found view with back action |
| 409 | `SLOT_UNAVAILABLE`, `INVALID_STATUS_TRANSITION`, `REVIEW_EXISTS`, `ALREADY_PUBLISHED`, `ALREADY_VERIFIED`, `LEAVE_CONFLICT`, `AVAILABILITY_CONFLICT`, `BLOCK_CONFLICT`, `PAYOUT_CURRENCY_MISMATCH` | toast + refetch slot/list tags |
| 422 | `VALIDATION_ERROR`, `CLINIC_INACTIVE`, `CLINIC_NOT_ASSIGNED`, `CONSULTATION_TYPE_UNSUPPORTED` | map `errors[].path` onto form fields (RHF `setError`); clinic codes → toast + reset clinic selector |
| 429 | rate limiter | toast “Too many attempts, try in a few minutes” |
| 503 | `MAINTENANCE_MODE` | global maintenance banner (poll `GET /status` every 60s) |
| 500 | `INTERNAL_ERROR` | generic toast + retry affordance |

---

## 9. API Integration Map (all endpoints)

Base: `${VITE_API_URL}` (= `http://localhost:4000/api/v1`). `L` = lazy (no auto refetch), `P` = provides tags.

### 9.1 Public (no auth)

| Method + path | Purpose / key params | RTK Query hook |
|---|---|---|
| `GET /doctors` | Search §39: `search, specialization, location, language, minExperience, maxFee, minRating, consultationType, clinicId, date, availableOnly, sort, page, limit` → paginated; each doctor includes `clinics[]` (id/name/city/address/timezone) | `useSearchDoctorsQuery` (L) |
| `GET /doctors/:id` | Profile; includes `clinics[]` for the location selector | `useGetDoctorQuery` |
| `GET /doctors/:id/availability?date=YYYY-MM-DD&consultationType=&clinicId=` | Bookable slots; `clinicId` switches to that clinic's schedule/timezone (omit for legacy schedule). Also `GET /availability/doctors/:id` alias | `useGetAvailabilityQuery` (L) |
| `GET /clinics` | Active clinics (§53): `{id, name, address, city, timezone, isActive, _count.doctors}` | `useListClinicsQuery` (L) |
| `GET /clinics/:id` | Clinic detail + `doctors[]` (`id`, `fullName`, `profilePhoto`) | `useGetClinicQuery` |
| `GET /doctors/:id/reviews` | Public reviews; alias `GET /reviews/doctors/:id` | `useDoctorReviewsQuery` |
| `GET /specializations` | Filter dropdowns | `useGetSpecializationsQuery` (L, long `keepUnusedFor`) |
| `GET /settings` | Policies: `cancellation_window_hours`, `refund_policy`, `leave_policy`, `slot_duration_minutes`, `currency`, `timezone`, `payment_mode` | `useGetPublicSettingsQuery` (L) |
| `GET /status` | `{ maintenance: bool }` — poll 60 s | `useGetStatusQuery` (L, `pollingInterval`) |
| `GET /cms/:slug` | Static pages | `useGetCmsQuery` (L) |

### 9.2 Auth & profile

| Method + path | Body | Notes |
|---|---|---|
| `POST /auth/register/patient` | `{fullName, email, password, phone?}` | 201 `data: null` — no session yet; verify email next |
| `POST /auth/register/doctor` | same | 201 `data: null`; creates DOCTOR profile with `verificationStatus = PENDING` |
| `POST /auth/login` | `{email, password}` | → `{accessToken, user}`; sets refresh cookie |
| `POST /auth/refresh` | — | cookie → `{accessToken}`; guest (no cookie) → 200 `{accessToken: null}` (not 401) |
| `POST /auth/logout` | — | clears `refresh_token` + `session_hint` cookies |
| `POST /auth/verify-email` | `{token}` | from `?token=` link |
| `POST /auth/forgot-password` / `POST /auth/reset-password` | `{email}` / `{token, password}` | always show generic success (no user enumeration) |
| `GET /users/me` · `PATCH /users/me` | account fields / `{phone}` | shared account info; `PATCH` updates **phone only** |
| `GET /patients/me` · `PATCH /patients/me` | patient profile | §28 profile edit |
| `GET /patients/me/dashboard` | — | patient home cards |

### 9.3 Doctor self-service (`/doctors/me…`)

| Method + path | Body / notes |
|---|---|
| `GET /doctors/me` · `PATCH /doctors/me` | profile + verification status (§17.1) |
| `POST /doctors/me/documents` | `multipart`: `file` + `type` (`CERTIFICATE|ID_PROOF|LICENSE`) — **HTML form, not JSON** |
| `POST /doctors/me/submit` | submit verification (any non-`VERIFIED` → `PENDING`; `409 ALREADY_VERIFIED` if already verified) |
| `GET/POST /doctors/me/availability`, `PATCH/DELETE /doctors/me/availability/:id` | weekly rows: `dayOfWeek, startTime, endTime, breakStart?, breakEnd?, slotDuration?, isActive` — **must use the same Zod rules** (§18.1, form-level errors) |
| `GET /doctors/me/clinics` | own clinic assignments → `[{clinic: {id, name, address, city, timezone, isActive}}]` (§53) |
| `POST /doctors/me/clinics` | `{clinicId}` — attach self to an active clinic (201; `422 CLINIC_INACTIVE`) |
| `DELETE /doctors/me/clinics/:clinicId` | detach; also removes that clinic's schedules (404 if not assigned) |
| `GET /doctors/me/clinic-schedules?clinicId=` | per-clinic weekly rows incl. `clinic {id, name, timezone}` |
| `POST /doctors/me/clinic-schedules` | `{clinicId, dayOfWeek, startTime, endTime, slotDuration?}` → 201; `409 AVAILABILITY_CONFLICT` on overlap; `422 CLINIC_NOT_ASSIGNED` / `CLINIC_INACTIVE` |
| `PATCH/DELETE /doctors/me/clinic-schedules/:id` | `{dayOfWeek?, startTime?, endTime?, slotDuration?}` — ownership enforced |
| `GET/POST /doctors/me/leaves`, `DELETE /doctors/me/leaves/:id` | `{leaveStart, leaveEnd, reason?}` → 201 `{leave, affectedAppointments}`; `leave.affectsBooked` drives the AUTO_FLAG toast; with `leave_policy=PREVENT` and overlaps → 409 `LEAVE_CONFLICT` (§18.2) |
| `GET/POST /doctors/me/blocked-slots`, `DELETE /doctors/me/blocked-slots/:id` | `{blockDate, startTime, endTime, reason?}` |
| `GET /doctors/me/earnings` | `{payable, platformFee, gross, recent[]}` |
| `GET /doctors/me/transactions?page&limit` | paginated earnings + payment refs |
| `GET /doctors/me/dashboard` · `GET /doctors/me/dashboard/charts` | metrics + chart series (§47) |

### 9.4 Appointments (both roles)

| Method + path | Roles | Body |
|---|---|---|
| `POST /appointments` | PATIENT | `{doctorId, appointmentDate, startTime, consultationType, clinicId?, reason?, couponCode?}` → **201** `{holdId, paymentId, orderId, holdExpiresAt, payable, currency, discount, couponId, reason}` (10-min hold; **no appointment row yet**; `consultationType` is `IN_PERSON|VIDEO|PHONE`). `clinicId` selects the clinic schedule/timezone; omit for legacy schedule |
| `GET /appointments?page&limit&status` | PATIENT, DOCTOR | own list; only `page`, `limit`, `status` are supported; each row includes `clinic {id, name, city}` when set |
| `GET /appointments/:id` | P, D | detail; includes `clinic {id, name, address, city, timezone}` when set |
| `POST /appointments/:id/cancel` | P, D | `{reason?}` — policy from `/settings` → refund eligibility |
| `POST /appointments/:id/reschedule` | PATIENT | `{appointmentDate, startTime}` — keeps the appointment's existing `clinicId` |
| `POST /appointments/:id/complete` | DOCTOR | `{notes?}` (validator accepts `diagnosis` but the service currently persists `notes` only) |
| `POST /appointments/:id/no-show` | DOCTOR | — |
| `POST /appointments/:id/session` | DOCTOR | create consult session |
| `GET /appointments/:id/join` | P, D | join window payload (§41) |

### 9.5 Payments, refunds, coupons

| Method + path | Body |
|---|---|
| `POST /payments/create-order` (PATIENT) | `{paymentId}` → `{gateway, mode, orderId, internalOrderId, amount, currency, keyId, sandbox?}` (`sandbox: {txnId, signature}` in `test_sandbox`) |
| `POST /payments/verify` (PATIENT) | `{paymentId, txnId, signature}` → `{appointmentId}` — **never send amount** (§111); duplicate verify is idempotent |
| `GET /payments/:id` | payment status (poll while `CREATED`/`PENDING`) |
| `POST /payments/:id/refund` (perm `payments.refund`) | `{amount?, reason}` — admin alias of `/admin/...` |
| `GET /refunds`, `GET /refunds/:id` (PATIENT) | own refund history (§22); list accepts **only** `page`/`limit` (no payment filter) |
| `POST /coupons/validate` (PATIENT) | `{code, doctorId, amount}` → discount preview before booking |
| `GET /reports`, `POST /reports/export` | top-level alias of admin reports (`reports.read` / `reports.export`) |

> **Backend caveat:** `GET /refunds` currently returns `total = page length`; do not rely on its `pagination.total` until fixed.

### 9.6 Healthcare

| Method + path | Roles / notes |
|---|---|
| `POST /prescriptions` · `PATCH /prescriptions/:id` · `POST /prescriptions/:id/publish` | DOCTOR; body requires `appointmentId`; items `medicineName, dosage?, frequency?, duration?, route?, instructions?`; headers `diagnosis?, instructions?, followUpDate?` (§25); `PATCH` → 409 `ALREADY_PUBLISHED` once published |
| `GET /prescriptions`, `GET /prescriptions/:id` | PATIENT, DOCTOR — doctor list is own-scoped only (no `patientId` filter); patient sees published only |
| `GET/POST /medical-records`, `GET /medical-records/:id` | list/detail both roles; **create PATIENT `multipart`**: `file` + `type` (`CONSULTATION|PRESCRIPTION|LAB_REPORT|MEDICAL_DOCUMENT|DIAGNOSIS`) + `title`, optional `notes`, `appointmentId` |
| `POST /reviews` (PATIENT), `PATCH/DELETE /reviews/:id`, `POST /reviews/:id/report` | §27 — 409 `REVIEW_EXISTS` after same doctor visit; report sets status `REPORTED` |
| `POST /reviews/:id/reply` | DOCTOR |
| `POST /complaints`, `GET /complaints`, `GET /complaints/:id` | P, D (§28); body `{subject, description, priority?, appointmentId?}` |

### 9.7 Notifications & files

| Method + path | Notes |
|---|---|
| `GET /notifications?page&limit&unread=true` | paginated |
| `PATCH /notifications/:id/read`, `PATCH /notifications/read-all` | update **optimistically**, invalidate `Notification` tag |
| `POST /notifications/device-tokens` | `{token, platform?}` — register web/mobile push token (any auth role) |
| `DELETE /notifications/device-tokens/:token` | unregister push token |
| `GET /files/:fileKey/signed-url` (auth) | ownership-checked — use for record/document previews |
| `GET /files/:fileKey?exp=…&sig=…` | short-lived signed download |

> **Private files rule (§111):** never hard-code storage URLs; assets come back as `fileKey`/signed URL. Re-fetch the signed URL per view; `GET /files/:key/signed-url` returns **403 if unauthorized** — treat it as “no access”, not an error to retry.

### 9.8 Admin (`/admin/*`, every route has `requirePermission`)

| Group | Endpoints (all after `authenticate` + admin rate-limit) |
|---|---|
| Dashboard | `GET /dashboard?from&to` (`dashboard.read`) |
| Users | `GET /users`, `GET /users/:id`, `PATCH /users/:id`, `POST .../activate|deactivate|suspend|restore`, `DELETE /users/:id` (`users.read/write/suspend`) |
| Admin staff | `GET /admin-roles`, `GET/POST /admin-users`, `PATCH /admin-users/:id` (`admins.*`; permission-gated, seeded only for `SUPER_ADMIN`) |
| Specializations | `GET/POST /specializations`, `PATCH/DELETE /specializations/:id` (`specializations.*`) |
| Clinics | `GET/POST /clinics`, `PATCH/DELETE /clinics/:id`, `POST /clinics/:id/doctors` (`{doctorId}`), `DELETE /clinics/:id/doctors/:doctorId` (`clinics.read` / `clinics.write`; delete = soft deactivate, §53) |
| Doctors | `GET /doctors?verificationStatus=`, `GET /doctors/pending`, `POST /doctors/:id/approve|reject|suspend` (`doctors.read`, `doctors.verify`, `doctors.reject`, `doctors.suspend`; reject body has `reason`) |
| Appointments | `GET /appointments`, `POST /appointments/:id/cancel|reschedule` (`appointments.read`, `appointments.cancel`, `appointments.reschedule`) |
| Payments/Refunds | `GET /payments`, `POST /payments/:id/refund`, `GET /refunds`, `POST /refunds/:id/retry` (`payments.read` / `payments.refund`) |
| Payouts | `GET /payouts`, `POST /payouts/:doctorId/run|retry|sync` (`payments.read` / `payments.refund`; §30) |
| Reviews / Complaints | `GET /reviews`, `POST /reviews/:id/moderate` (`VISIBLE|HIDDEN|REMOVED`); `GET /complaints`, `PATCH /complaints/:id` (`status`, `resolution`, `assignedAdmin`) |
| Coupons | `GET/POST /coupons`, `PATCH/DELETE /coupons/:id` (`coupons.read` / `coupons.write`) |
| Reports | `GET /reports`, `/reports/appointments`, `/reports/revenue`, `/reports/doctors`, `POST /reports/export` (`reports.read` / `reports.export`) |
| CMS / Settings | `GET/POST /cms`, `PATCH /cms/:id`, `POST /cms/:id/publish` (`cms.read` / `cms.write`); `GET/PATCH /settings` (`settings.read` / `settings.write`; critical keys audited, §34) |
| Audit | `GET /audit-logs?page&limit` — read-only viewer (`audit_logs.read`, §49) |

**403 handling:** if the logged-in admin lacks a permission, hide the tab/button via `user.permissions ?? INITIAL_MATRIX` (§49.2) **and** render the server 403 message when an API call is denied — belt & braces.

---

## 10. Feature Modules — Public & Patient

### 10.1 Auth pages (`features/auth/pages/`)

- **Login** — RHF + zod (`email`, `password`); on success `setSession` then `navigate(from ?? roleHome)`. Show `403 ACCOUNT_SUSPENDED` as a blocking banner.
- **Register** — role toggle (Patient / Doctor) → posts to `/auth/register/patient|doctor`; success screen: “check your email to verify” (both roles continue explorably).
- **Forgot/Reset/Verify** — generic success toasts; Reset reads `?token=`.

### 10.2 Booking flow (`features/booking/`) — the core journey

```text
/doctors  →  /doctors/:id  →  /patient/booking/:doctorId  →  /patient/payment/:paymentId  →  success
```

1. **Doctor details page**: profile query + tabs (About / Availability / Reviews) / useGetSpecializationsQuery for the filter sidebar; filters sync to URL search params so results are shareable. If the profile has `clinics[]`, show a **location selector**; `GET /doctors?clinicId=` can also pre-filter search results (§53).
2. **Slot picker** (`SlotPicker`): calendar (next 14 days) + `useGetAvailabilityQuery({doctorId, date, consultationType, clinicId})`. Disable past dates; the API returns `{date, consultationType, clinicId, slots: string[]}` (`HH:mm` starts) — render one grid cell per string. Clinic slots are derived from `ClinicSchedule` and the clinic timezone; with no clinic selected, the legacy weekly schedule is used. A doctor assigned to clinics still needs a per-clinic schedule or the grid is empty.
3. **Confirm step**: reason (optional) + coupon box → `POST /coupons/validate {code, doctorId, amount}` live preview; policies from `/settings` rendered under the CTA (“Free cancellation until Xh before”).
4. **Create appointment** → `POST /appointments {doctorId, appointmentDate, startTime, consultationType, clinicId?, reason?, couponCode?}` → 201 `{holdId, paymentId, orderId, holdExpiresAt, payable, currency, discount, couponId, reason}` (no appointment row yet) → `booking` slice starts a **10-minute hold countdown**; navigate to payment immediately. The appointment is created only when `POST /payments/verify` succeeds, and it inherits the hold's `clinicId`.
   - 409 `SLOT_UNAVAILABLE` → toast + auto-invalidate `Slot` tag (grid refreshes itself).
   - 422 `CLINIC_NOT_ASSIGNED` / `CLINIC_INACTIVE` → toast + reset the clinic selector, refetch the doctor's clinics.
5. **Payment step** → §13.
6. **Success page**: appointment # + “Add to calendar” (generate .ics client-side) + link to appointment detail.

### 10.3 My Appointments (patient)

- List = `useListAppointmentsQuery({page, limit, status})` with status tabs (matches backend enums). Cards: doctor, datetime + slot timezone, status badge, **guided actions** derived client-side from the appointment `status` (backend does not return `nextAllowedActions`):
  - `PENDING_PAYMENT` is not produced by this backend (appointments are created `CONFIRMED` on verification); an unpaid booking is only an ACTIVE hold + `CREATED` payment. Resume from the payment route while the `booking` slice still holds `paymentId` — no backend endpoint lists active holds, so a reload loses the handle,
  - CONFIRMED → cancel (confirm dialog → policy from `/settings` shown in dialog), reschedule (re-uses `SlotPicker`),
  - COMPLETED → review form + prescriptions link + “Book again”.
- Detail page adds refund status via `GET /refunds` (patient-scoped; match `paymentId` client-side — the list has no payment filter) and `GET /appointments/:id/join` button enabled only inside the join window (§41) — mirror server message `JOIN_WINDOW_CLOSED`.

### 10.4 Medical records & prescriptions (patient)

- Records: list + upload (drag-drop → `FormData` with `file` plus required `type` and `title`, optional `notes`/`appointmentId` — **do not set `Content-Type` manually**), view via `GET /files/:key/signed-url` → open `<img>`/PDF in new tab. Use `queryFn` with `FormData` and let `fetchBaseQuery` set the multipart boundary.
- Prescriptions: read-only list + detail; “Download” renders printable view (window.print) from structured `items[]` — never render backend HTML (§111).

### 10.5 Notifications, complaints, profile (patient)

- Notification bell in layout: badge from `unread=true` count query, `pollingInterval: 30_000` while authenticated (polling, not websockets — no realtime endpoint exists); list page with mark-one/mark-all optimistic updates.
- Complaints: create form (`subject`, `description`, optional `priority`), own list, detail with status timeline.
- Profile/settings: `GET/PATCH /patients/me` + `PATCH /users/me` (phone only) in one tabbed page. There is no authenticated change-password endpoint; password changes go through `/auth/forgot-password` → `/auth/reset-password`.

---

## 11. Feature Modules — Doctor

1. **Dashboard** — `GET /doctors/me/dashboard` (StatCards: today’s appointments, pending, monthly earnings, rating) + `GET /doctors/me/dashboard/charts` → Recharts (appointments/week, earnings/month — §47.1).
2. **Verification** — status banner (`PENDING/VERIFIED/REJECTED/SUSPENDED` + `rejectionReason`):
   - profile form (`PATCH /doctors/me`), document uploader (`POST /doctors/me/documents`, multipart), **Submit** disabled until required fields valid → `POST /doctors/me/submit` toast + status flips; REJECTED shows reasons + “re-submit”.
3. **Availability** — weekly grid (Mon–Sun rows): time `HH:mm` inputs, break pair, slot duration, active toggle; zod mirrors backend rules (`start<end`, break inside window, break pair together) so errors never bounce (§18.1). Row actions edit/delete with confirm;
   every mutation `invalidatesTags: ['Schedule', 'Slot']` so public slot queries refresh.
4. **Leaves / Blocked slots** — create/delete; after create, if `response.leave.affectsBooked` show the AUTO_FLAG warning toast (patients were auto-notified).
5. **Appointment list + detail** — same table as patient but with next-action buttons from the state machine (§24): `Start session` (→ `POST /:id/session`), `Complete` (notes modal → `POST /:id/complete`), `No-show`, cancel.
6. **Consultation room** — `GET /appointments/:id/join` → open `data.meetingUrl` (payload also has `provider`, `roomName`, `expiresAt`, optional `token`; §41). Show countdown until the window opens; blocked outside window explains `JOIN_WINDOW_CLOSED`.
7. **Patients** — appointments grouped by patient + the doctor’s `GET /prescriptions` (doctor-scoped; no `patientId` filter — filter client-side) and medical records the doctor has access to (ownership enforced server-side; 403 = no access).
8. **Prescriptions** — builder: dynamic medicines rows (RHF `useFieldArray`), validate each row (`medicineName` required; `dosage`/`frequency`/`duration`/`route`/`instructions` optional) → `POST /prescriptions` (unpublished) → **Publish** action (`POST /:id/publish`) makes it visible to the patient; edit until published (after publish the backend returns 409 `ALREADY_PUBLISHED`).
9. **Earnings** — summary cards from `/doctors/me/earnings` (`payable`, `platformFee`, `gross`) + transactions table (paginated `/me/transactions`). Display money as major units; payout states are `PENDING/PROCESSING/PAID/FAILED/ON_HOLD`.
10. **Reviews** — list from public `GET /doctors/:id/reviews` (own id) + reply box (`POST /reviews/:id/reply` → invalidate Review).
11. **Notifications / Settings** — same components as patient (shared `features/notifications`); profile fields save via `PATCH /doctors/me`, weekly availability via `/doctors/me/availability` (separate endpoints).
12. **Clinics / locations (§53)** — page lists `GET /doctors/me/clinics` (joined `clinic`), lets the doctor attach to an active clinic (`POST /doctors/me/clinics {clinicId}`) or detach (`DELETE /doctors/me/clinics/:clinicId`, which also drops that clinic's schedules), and manages a **separate weekly schedule per clinic** through `/doctors/me/clinic-schedules` (`clinicId, dayOfWeek, startTime, endTime, slotDuration?`). Enforce `start < end` and non-overlap client-side (backend returns `409 AVAILABILITY_CONFLICT`); invalidate `Clinic`, `Schedule`, and `Slot` tags after every mutation. Detaching a clinic with future bookings is a destructive confirm.

---

## 12. Feature Modules — Admin

Layout: sidebar grouping per doc §45 (Users / Doctors / Appointments / Payments…), each item rendered only if `can(perm)` (client mirror of §49.2).

1. **Dashboard** — date-range picker (`from`,`to`) → `GET /admin/dashboard?from&to`; StatCards + Recharts (revenue trend, appointments by status, top specializations) per §46.
2. **Users** — tabs Patients/Doctors/Suspended on one table (`GET /admin/users?role=&status=&search=&page=`); row actions: view drawer (`GET /admin/users/:id`), edit, activate/deactivate, **suspend (confirm w/ reason)**, restore, delete (danger, typed confirm). Every action invalidates `User`.
3. **Doctors / verification queue** — `GET /admin/doctors/pending` (or `?verificationStatus=VERIFIED|REJECTED|SUSPENDED`) with profile detail (documents via signed URLs), then **Approve / Reject(reason modal) / Suspend** — flips `verificationStatus` to `VERIFIED`/`REJECTED`/`SUSPENDED` (§17.2); rejections require `reason` and store it as `rejectionReason` (zod).
4. **Specializations** — inline CRUD table (create modal: name/slug). `DELETE` always soft-deletes (`isActive=false`, `deletedAt` set) — no in-use 409; warn in the UI when the specialization is referenced by doctors.
5. **Appointments** — heavy table w/ filters (doctor, patient, status, date range) + admin cancel/reschedule modals (both audited server-side).
6. **Payments / Refunds / Payouts** — three pages: payments list + **Refund action** (amount ≤ refundable, reason required) → row moves to refunds; refunds page with status + `retry` for FAILED; payouts page runs batch `POST /payouts/:doctorId/run` (confirm: “mark all PENDING earnings PAID”) plus `retry`/`sync` for FAILED/ON_HOLD payouts.
7. **Reviews moderation** — list + `POST /reviews/:id/moderate` (`VISIBLE|HIDDEN|REMOVED`; reported reviews are `REPORTED`), **Complaints** — `PATCH /complaints/:id` with `status` (`OPEN|IN_PROGRESS|RESOLVED|REJECTED`), `resolution`, `assignedAdmin`.
8. **Coupons** — CRUD with type/value/expiry/usage-limit fields; validation errors from backend zod (`couponSchemas`) map to fields.
9. **Reports** — tabs (Appointments / Revenue / Doctors) using the dedicated endpoints + unified `GET /admin/reports` summary cards; **Export** button: `POST /admin/reports/export` returns **202** → toast “Export queued — you’ll get a notification”, or **200 CSV** → `window.location` fetch → download blob (handle both, §33).
10. **CMS** — page list, create/edit (title/slug/body), `POST /cms/:id/publish`; body treated as plain text → `<pre>`/markdown renderer, **no `dangerouslySetInnerHTML`** (§111).
11. **Settings** — grouped key/value editor from `GET /admin/settings`; each save is a single `PATCH /admin/settings {key, value}`. Critical keys are `platform_commission_pct`, `refund_policy`, `cancellation_window_hours`, `leave_policy`, `maintenance_mode` (gated by `can('settings.write')`, server-audited). `payment_mode` is env-derived (`/settings` read-only), not writable.
12. **Admin users / Audit logs** — staff CRUD (`admins.read`/`admins.write`, seeded only for SUPER_ADMIN; roles from `GET /admin-roles`) and read-only audit table (`audit_logs.read`; actor, action, resource, IP; paginated).
13. **Clinics / locations (§53)** — CRUD table (`GET /admin/clinics` with `_count` and assigned doctors; `POST /clinics`, `PATCH /clinics/:id`; `DELETE` = soft **deactivate**, never hard-delete history). Add a doctor-assignment panel: `POST /clinics/:id/doctors {doctorId}` / `DELETE /clinics/:id/doctors/:doctorId`. Gate the nav/actions on `clinics.read` / `clinics.write` (operations role has read-only); invalidate `Clinic`, `DoctorList`, `Slot` after mutations.

---

## 13. Payments Integration

Checkout uses the **Razorpay standard flow** (§20/§21); the backend verifies the signature — the frontend never decides amounts (§111).

```text
1. Booking step done -> ACTIVE hold (10 min) + payment record `CREATED` (no appointment row yet).
2. POST /payments/create-order { paymentId }
      -> { gateway, mode, orderId, internalOrderId, amount, currency, keyId, sandbox? }
3. Lazily load https://checkout.razorpay.com/v1/checkout.js (script-once loader),
   open Razorpay({ key: keyId, order_id: orderId, name, description, prefill:{email, contact},
                   theme:{color} })
4. handler(response) -> POST /payments/verify
      { paymentId, txnId: response.razorpay_payment_id, signature: response.razorpay_signature }
      ok   -> invalidate Appointment + Payment, clear booking hold, navigate /patient/booking-success/:appointmentId (use the returned `appointmentId`)
      fail -> show retry; poll GET /payments/:id until webhook settles (webhook is source of truth, §21.2)
5. User closes modal -> poll GET /payments/:id for up to hold expiry; then “payment window expired” state.
```

- **`payment_mode === 'test_sandbox'`** (from `/settings`): render a sandbox panel where the “gateway” simulates success/failure instead of loading checkout.js. Never branch on local env vars — the mode comes from the **server setting**.
- Failure states to cover: `FAILED` payment (retry create-order), expired hold, and double submit (verification is idempotent and returns the same `appointmentId`; still disable the button while `isLoading`).

---

## 14. Notifications & Live Data

- No websocket endpoint exists → **polling** model:
  - Header bell: `useListNotificationsQuery(undefined, { pollingInterval: 30_000, skip: status !== 'authenticated' })` with `unread=true` for the badge.
  - Settings page poll 60 s (`/status`) for maintenance banner.
  - Push: on login call `POST /notifications/device-tokens {token, platform}`; on logout `DELETE /notifications/device-tokens/:token`.
- Mark-as-read flow: dispatch optimistic `onQueryStarted` update → server PATCH → on error roll back the patch.
- In-page refresh on real-time-ish events: after mutations that trigger backend jobs (booking, leave, complete), tag invalidation already refetches relevant lists — no manual refresh buttons except an explicit “Retry” on error states.

---

## 15. Security Rules (doc §111)

| Rule (§111) | How this plan enforces it |
|---|---|
| No secrets in frontend | Only `VITE_API_URL` + `VITE_RAZORPAY_KEY_ID` (public gateway key); `PAYMENT_KEY_SECRET`, JWT/SMTP creds stay server-side |
| Don’t trust frontend role values | `RequireAuth`/`RequireRole` only shape UI; every call still passes backend `requireRole`/`requirePermission` — handle server 403 everywhere |
| Don’t trust payment amount | `create-order {paymentId}` / `verify` never send amount — backend computes from the payment record |
| No permanent private storage URLs | Files fetched via `GET /files/:fileKey/signed-url` per view; short-lived `sig` links only |
| No untrusted HTML | No `dangerouslySetInnerHTML`; prescriptions/CMS rendered from structured fields / markdown-it with sanitization |
| Validate forms | RHF + zod schemas mirroring backend validators (same rules ⇒ no 422 surprises); zod `resolver` on every form |
| Handle token expiration | `baseQueryWithReauth` single-flight refresh on 401; `refreshOnBoot` restores sessions; `clearSession` → `/login` on failure |
| Protect routes | `RequireAuth` + `RequireRole` on all §43–§45 private trees |
| Permission-aware UI | Render nav items/buttons from `user.permissions ?? INITIAL_MATRIX` (§49.2) as a UX mirror only |

Additional hardening: access token **memory-only** (Redux) — nothing sensitive in `localStorage`; `credentials: 'include'` scoped httpOnly cookie; auth headers set only via `prepareHeaders`; no API logging in production builds.

---

## 16. Testing, Lint & CI

### Step 16.1 — Tooling

```bash
npm i -D vitest @testing-library/react @testing-library/jest-dom msw jsdom
```

`vite.config.js` gains a `test` block (`environment: 'jsdom'`, `setupFiles: './tests/setup.js'`).

### Step 16.2 — What to test (priority order)

1. **Envelope + error mapper** — `unwrap`, `unwrapList`, `handleApiError` code→toast table (pure units).
2. **auth flow with MSW** — boot refresh success/failure, login → role home, 401 → silent refresh → retry, logout clears state.
3. **Booking journey** — slot select → create appointment → hold countdown → payment step; `SLOT_UNAVAILABLE` (409) shows toast + grid refetch (mock MSW 409 once then success).
4. **Guards** — guest→/login, patient→/admin denied, admin with missing permission hides button but server 403 still surfaces.
5. **Prescription builder & schedule form validation** — field-level zod errors match backend rules.
6. **Money/date formatting** — minor-unit rendering (e.g. `50000` → `500.00`).
7. **Clinic flow (§53) with MSW** — clinic selector drives `availability?clinicId=`, booking sends `clinicId`, `422 CLINIC_NOT_ASSIGNED`/`CLINIC_INACTIVE` surface correctly, and the doctor clinic-schedule form shows `409 AVAILABILITY_CONFLICT` on overlap.

### Step 16.3 — CI gate

```bash
npm run lint && npm test && npm run build   # all three must exit 0
```

Same pattern as backend (`typecheck & npm test`): no merge with a red step.

---

## 17. Build & Deploy

### Step 17.1 — Local dev

```bash
# backend (port 4000)
cd backend && npm run dev
# frontend (port 5173)
cd frontend && echo 'VITE_API_URL=http://localhost:4000/api/v1' > .env.local && npm run dev
```

CORS: backend already allows `http://localhost:5173` (add origin via `CORS_ORIGINS` in backend `.env` if Vite uses another port/frame).

### Step 17.2 — Production

```bash
npm run build      # dist/ is static
```

- Serve `dist/` behind nginx with SPA fallback: `try_files $uri /index.html;` (deep links like `/patient/appointments/:id` must not 404).
- Set `VITE_API_URL` at **build time** (e.g. `https://api.example.com/api/v1`).
- Add `.env.production.example`; never bake `.env.local` values into images.

---

## 18. Integration Order & Test Checklist

### Step 18.1 — Build order (each phase ends green: lint + tests + build)

| # | Phase | Done when |
|---|---|---|
| 1 | Scaffold, Tailwind, store, baseQuery, envelope/error utils, guards, layouts | boots; boot-refresh MSW test passes |
| 2 | Auth pages + `/doctor`/`/patients/me` profile fetch | login for all 3 roles routes correctly; expired-token test passes |
| 3 | Public: home, search (incl. `clinicId` filter), doctor detail + clinic selector, specializations, `/settings` policies, `/status` banner | search + filters + pagination work against live API; public `/clinics` renders |
| 4 | **Booking journey** end-to-end incl. sandbox payment (with optional `clinicId`) | hold (`holdId`/`paymentId`) → verify → `appointmentId` → CONFIRMED happy path on live backend |
| 5 | Patient: appointments (cancel/reschedule/join), records, prescriptions, notifications, complaints | §43 page list complete |
| 6 | Doctor: verification → availability → clinics/per-clinic schedule → appointments → complete/prescriptions → earnings/charts | §44 page list complete |
| 7 | Admin: dashboard → users → verification queue → clinics → payments/refunds/payouts → reports → coupons/CMS/settings/audit | §45 tree complete; 403 paths verified |
| 8 | Polish: empty/error/loading states, toasts audit, a11y pass, perf (code-split routes with `React.lazy`) | QA checklist below |

### Step 18.2 — QA checklist (against live backend)

- [ ] Register → verify-email → login (patient & doctor)
- [ ] Search/filter doctors; open profile; 14-day slot grid reflects a booked slot disappearing after cancel
- [ ] Admin creates a clinic and assigns a doctor; `GET /doctors?clinicId=` narrows results and profiles expose `clinics[]`
- [ ] Doctor attaches to a clinic + creates a per-clinic schedule → `availability?clinicId=` shows those slots; booking sends `clinicId` and the appointment detail shows the clinic
- [ ] Unassigned doctor + `clinicId` → `422 CLINIC_NOT_ASSIGNED`; inactive clinic → `422 CLINIC_INACTIVE`; overlapping clinic schedule → `409 AVAILABILITY_CONFLICT`
- [ ] Book → hold countdown → sandbox pay → success page → appointment CONFIRMED
- [ ] 409 `SLOT_UNAVAILABLE` path (double-book from two tabs) shows friendly toast
- [ ] Cancel within/outside `cancellation_window_hours` — refund states per `/settings` policy
- [ ] Reschedule flow updates slot grid; patient notified via in-app notification (bell)
- [ ] Doctor: submit verification → admin approve → doctor can receive bookings
- [ ] Leave with overlapping bookings: default `leave_policy=PREVENT` → 409 `LEAVE_CONFLICT`; non-PREVENT policy → 201 with `leave.affectsBooked` AUTO_FLAG warning toast
- [ ] Complete appointment → prescription published → visible to patient
- [ ] Medical record upload (multipart) + signed-URL view + unauthorized file → `403 FORBIDDEN` handled as no-access
- [ ] Admin: suspend user → that user’s next API call handled gracefully; permission-hidden nav matches matrix
- [ ] Reports export: 202-queued toast path and 200-CSV download path
- [ ] 401 anywhere → silent refresh → original request retried, no logout flash
- [ ] `npm run lint && npm test && npm run build` all exit 0

---

*End of plan. Backend contract: `backend-integration-guide.md` (§1–§56, 109/109 tests green, including §53 Multiple Clinics). Page inventory source: master doc §43 (patient), §44 (doctor), §45 (admin), §111 (frontend security).*
