# Doctor Appointment System — Backend Integration Guide

> **Scope:** Step-by-step backend implementation guide derived from `doctor-appointment-system-complete-documentation.md`.
>
> **Stack:** Node.js + Express + TypeScript + PostgreSQL + Prisma + Redis (BullMQ).
>
> **Database:** PostgreSQL (mandatory).
>
> **Roles:** `PATIENT`, `DOCTOR`, `ADMIN`, `SUPER_ADMIN` with permission-based admin access.
>
> **Architecture Stay:** Route → Controller → Service → PostgreSQL (controllers thin; business rules *and* Prisma queries live in services — there is no separate repository layer, see §1.2).

---

## Table of Contents

1. [Tech Stack & Conventions](#1-tech-stack--conventions)
2. [Project Setup & Folder Structure](#2-project-setup--folder-structure)
3. [Environment Configuration](#3-environment-configuration)
4. [PostgreSQL Setup (Docker + Prisma)](#4-postgresql-setup-docker--prisma)
5. [Database Schema — Core Tables](#5-database-schema--core-tables)
6. [Database Schema — Scheduling Tables](#6-database-schema--scheduling-tables)
7. [Database Schema — Appointment / Payment Tables](#7-database-schema--appointment--payment-tables)
8. [Database Schema — Healthcare / Support Tables](#8-database-schema--healthcare--support-tables)
9. [Database Schema — Admin / RBAC / Audit Tables](#9-database-schema--admin--rbac--audit-tables)
10. [Constraints, Indexes & Migrations](#10-constraints-indexes--migrations)
11. [API Response Standard & Error Handling](#11-api-response-standard--error-handling)
12. [Validation Strategy](#12-validation-strategy)
13. [Authentication Module (Step-by-step)](#13-authentication-module-step-by-step)
14. [Authorization / RBAC Middleware](#14-authorization--rbac-middleware)
15. [User Profile Module](#15-user-profile-module)
16. [Specialization Module (Admin)](#16-specialization-module-admin)
17. [Doctor Registration & Verification Module](#17-doctor-registration--verification-module)
18. [Doctor Schedule Module](#18-doctor-schedule-module)
19. [Availability Engine](#19-availability-engine)
20. [Appointment Engine & Double-Booking Prevention](#20-appointment-engine--double-booking-prevention)
21. [Payment Module & Webhooks](#21-payment-module--webhooks)
22. [Refund Module](#22-refund-module)
23. [Cancellation & Rescheduling](#23-cancellation--rescheduling)
24. [Consultation, Completion & No-Show](#24-consultation-completion--no-show)
25. [Prescription Module](#25-prescription-module)
26. [Medical Records Module](#26-medical-records-module)
27. [Reviews Module](#27-reviews-module)
28. [Complaints Module](#28-complaints-module)
29. [Coupons Module](#29-coupons-module)
30. [Doctor Earnings & Payouts](#30-doctor-earnings--payouts)
31. [Notifications & Background Jobs](#31-notifications--background-jobs)
32. [Admin Dashboard & Management APIs](#32-admin-dashboard--management-apis)
33. [Reports & Audit Logs](#33-reports--audit-logs)
34. [CMS & System Settings](#34-cms--system-settings)
35. [File Upload Module](#35-file-upload-module)
36. [Security Hardening](#36-security-hardening)
37. [Docker, Deployment & Health Checks](#37-docker-deployment--health-checks)
38. [Integration Order & Test Checklist](#38-integration-order--test-checklist)
39. [Doctor Search Module](#39-doctor-search-module)
40. [Pagination, Sorting & Filtering](#40-pagination-sorting--filtering)
41. [Timezone Handling](#41-timezone-handling)
42. [Caching Strategy](#42-caching-strategy)
43. [Search Performance](#43-search-performance)
44. [Soft Delete Strategy](#44-soft-delete-strategy)
45. [Maintenance Mode](#45-maintenance-mode)
46. [Data Retention & Privacy Compliance](#46-data-retention--privacy-compliance)
47. [Doctor & Patient Dashboard Data APIs](#47-doctor--patient-dashboard-data-apis)
48. [Admin User Management (Full)](#48-admin-user-management-full)
49. [Consolidated API Structure](#49-consolidated-api-structure)
50. [Performance Requirements & Optimization](#50-performance-requirements--optimization)
51. [Monitoring, Logging & Observability](#51-monitoring-logging--observability)
52. [Backup, Disaster Recovery & RPO/RTO](#52-backup-disaster-recovery--rpor-to)
53. [Clinic / Multiple Locations (Phase 2)](#53-clinic--multiple-locations-phase-2)
54. [Group Practice / Organizations (Phase 3)](#54-group-practice--organizations-phase-3)
55. [Delivery Scoping: MVP, Phase 2, Phase 3](#55-delivery-scoping-mvp-phase-2-phase-3)
56. [Production Readiness Checklist](#56-production-readiness-checklist)

---

## 1. Tech Stack & Conventions

### 1.1 Backend stack

```text
Node.js (LTS)
Express.js
TypeScript
PostgreSQL 15+        <-- mandatory
Prisma ORM
Redis
BullMQ (background jobs)
JWT (access + refresh)
argon2 (password hashing)
Zod (schema validation)
Multer (uploads)
Helmet, cors, express-rate-limit
Winston/Pino (structured logging)
Razorpay or Stripe (payments)
```

### 1.2 Layering contract

```text
HTTP → Route → Middleware (auth, rbac, validate, rate-limit)
            → Controller (thin: parse req, call service, send res)
            → Service (business rules, transactions, Prisma queries)
            → PostgreSQL
```

> **Note:** Services query Prisma directly — Prisma *is* the data-access layer. A `repositories/` layer is intentionally omitted; add one only if query logic ever outgrows services.

### 1.3 Conventions

- All API routes are versioned: `/api/v1/...`.
- All timestamps stored in **UTC** (`timestamptz` in Postgres, `DateTime` in Prisma).
- Money stored as **integer minor units** (paise/cents) in `Int`/`BigInt` — never floats.
- Every table has `id`, `created_at`, `updated_at`; soft-deletable tables add `deleted_at`.
- Every request carries `request_id` (generated in middleware) for log correlation.
- Never trust client-provided role, price, or status.

---

## 2. Project Setup & Folder Structure

### Step 2.1 — Initialize the backend

```bash
mkdir backend && cd backend
npm init -y
npm install express cors helmet compression cookie-parser dotenv
npm install @prisma/client argon2 jsonwebtoken zod multer
npm install bullmq ioredis pino pino-http uuid
npm install -D typescript ts-node-dev @types/node @types/express @types/cors
npm install -D @types/jsonwebtoken @types/multer @types/cookie-parser prisma
npx tsc --init
```

### Step 2.2 — Folder structure (aligned with doc §112)

```text
backend/
├── src/
│   ├── config/            # env, prisma, redis, logger
│   ├── controllers/       # thin request handlers
│   ├── services/          # business logic + transactions + Prisma queries
│   ├── routes/            # /api/v1 route definitions
│   ├── middleware/        # auth, rbac, validate, error, rateLimit
│   ├── validators/        # Zod schemas
│   ├── jobs/              # BullMQ queues + processors
│   ├── events/            # domain event emitters
│   ├── utils/             # slot generator, refund calc, tokens
│   ├── types/             # shared TS types + enums
│   ├── app.ts             # express app
│   └── server.ts          # bootstrap
├── prisma/
│   ├── schema.prisma
│   ├── seed.ts
│   └── migrations/
├── tests/
└── docker-compose.yml
```

### Step 2.3 — `src/app.ts` skeleton

```ts
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { requestId } from './middleware/requestId';
import { errorHandler } from './middleware/errorHandler';
import { apiRouter } from './routes';

export const app = express();

app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGINS?.split(',') ?? [], credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(requestId);

app.use('/api/v1', apiRouter);

app.use(errorHandler);
```

---

## 3. Environment Configuration

### Step 3.1 — `.env.example`

```env
NODE_ENV=development
PORT=4000
CORS_ORIGINS=http://localhost:5173,http://localhost:3000

# PostgreSQL
DATABASE_URL=postgresql://app_user:app_password@localhost:5432/doctor_appt?schema=public

# Redis
REDIS_URL=redis://localhost:6379

# JWT
JWT_ACCESS_SECRET=change_me_access
JWT_REFRESH_SECRET=change_me_refresh
JWT_ACCESS_TTL=15m
JWT_REFRESH_TTL=30d

# Platform
DEFAULT_TIMEZONE=Asia/Kolkata
DEFAULT_CURRENCY=INR
DEFAULT_SLOT_DURATION=20

# Payments
PAYMENT_GATEWAY=razorpay
PAYMENT_KEY_ID=
PAYMENT_KEY_SECRET=
PAYMENT_WEBHOOK_SECRET=

# Storage / Notifications
S3_BUCKET=
S3_REGION=
S3_ACCESS_KEY=
S3_SECRET_KEY=
SMTP_URL=
FCM_SERVER_KEY=
```

### Step 3.2 — `src/config/env.ts` (fail fast)

```ts
import { z } from 'zod';
import 'dotenv/config';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string(),
  REDIS_URL: z.string(),
  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('30d'),
  DEFAULT_TIMEZONE: z.string().default('Asia/Kolkata'),
  DEFAULT_CURRENCY: z.string().default('INR'),
  DEFAULT_SLOT_DURATION: z.coerce.number().default(20),
});

export const env = schema.parse(process.env);
```

---

## 4. PostgreSQL Setup (Docker + Prisma)

### Step 4.1 — `docker-compose.yml` (dev)

```yaml
version: "3.9"
services:
  postgres:
    image: postgres:15
    environment:
      POSTGRES_USER: app_user
      POSTGRES_PASSWORD: app_password
      POSTGRES_DB: doctor_appt
    ports: ["5432:5432"]
    volumes: [pgdata:/var/lib/postgresql/data]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app_user -d doctor_appt"]
      interval: 5s
      timeout: 5s
      retries: 10

  redis:
    image: redis:7
    ports: ["6379:6379"]

  backend:
    build: .
    env_file: .env
    environment:
      # Inside the compose network "localhost" is the container itself —
      # point DATABASE_URL at the postgres service instead.
      DATABASE_URL: postgresql://app_user:app_password@postgres:5432/doctor_appt?schema=public
    ports: ["4000:4000"]
    depends_on:
      postgres: { condition: service_healthy }
      redis: { condition: service_started }
    command: sh -c "npx prisma migrate deploy && npm run dev"

volumes:
  pgdata:
```

### Step 4.2 — Prisma init

```bash
npx prisma init
```

`prisma/schema.prisma` header:

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"   // PostgreSQL is mandatory
  url      = env("DATABASE_URL")
}
```

### Step 4.3 — `src/config/prisma.ts`

```ts
import { PrismaClient } from '@prisma/client';
export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'production' ? ['error'] : ['warn', 'error'],
});
```

---

## 5. Database Schema — Core Tables

> All enums below are defined once and reused across the schema.

### Step 5.1 — Shared enums

```prisma
enum UserRole {
  PATIENT
  DOCTOR
  ADMIN
  SUPER_ADMIN
}

enum AccountStatus {
  ACTIVE
  INACTIVE
  SUSPENDED
  PENDING_VERIFICATION
  DELETED
}

enum VerificationStatus {
  PENDING
  VERIFIED
  REJECTED
  SUSPENDED
}

enum ConsultationType {
  IN_PERSON
  VIDEO
  PHONE
  HOME_VISIT
  EMERGENCY
  FOLLOW_UP
}

enum Gender {
  MALE
  FEMALE
  OTHER
  UNDISCLOSED
}
```

### Step 5.2 — `users` (base identity for all roles)

```prisma
model User {
  id            String        @id @default(uuid()) @db.Uuid
  email         String        @unique
  phone         String?       @unique
  passwordHash  String
  role          UserRole
  status        AccountStatus @default(PENDING_VERIFICATION)
  emailVerified Boolean       @default(false)
  lastLoginAt   DateTime?
  createdAt     DateTime      @default(now()) @map("created_at")
  updatedAt     DateTime      @updatedAt @map("updated_at")
  deletedAt     DateTime?     @map("deleted_at")

  patient       Patient?
  doctor        Doctor?
  adminUser     AdminUser?
  sessions      RefreshSession[]
  notifications Notification[]
  complaints    Complaint[]        @relation("ComplaintCreator")
  auditLogs     AuditLog[]

  @@index([role])
  @@index([status])
  @@map("users")
}
```

**Role logic:** `users.role` is the single source of truth for RBAC. A user can only ever own one of `patient` / `doctor` / `adminUser` profile rows.

### Step 5.3 — `patients`

```prisma
model Patient {
  id                String    @id @default(uuid()) @db.Uuid
  userId            String    @unique @map("user_id") @db.Uuid
  fullName          String    @map("full_name")
  dateOfBirth       DateTime? @map("date_of_birth") @db.Date
  gender            Gender    @default(UNDISCLOSED)
  profilePhoto      String?   @map("profile_photo")
  address           String?
  city              String?
  state             String?
  country           String?
  emergencyContact  String?   @map("emergency_contact")
  preferredLanguage String?   @map("preferred_language")
  createdAt         DateTime  @default(now()) @map("created_at")
  updatedAt         DateTime  @updatedAt @map("updated_at")
  deletedAt         DateTime? @map("deleted_at")

  user         User          @relation(fields: [userId], references: [id])
  appointments Appointment[]
  payments     Payment[]
  reviews      Review[]
  records      MedicalRecord[]
  prescriptions Prescription[]

  @@map("patients")
}
```

### Step 5.4 — `specializations`

```prisma
model Specialization {
  id        String    @id @default(uuid()) @db.Uuid
  name      String    @unique
  slug      String    @unique
  icon      String?
  isActive  Boolean   @default(true) @map("is_active")
  sortOrder Int       @default(0) @map("sort_order")
  createdAt DateTime  @default(now()) @map("created_at")
  updatedAt DateTime  @updatedAt @map("updated_at")
  deletedAt DateTime? @map("deleted_at")

  doctors      DoctorSpecialization[]
  coupons      Coupon[]
  appointments Appointment[]

  @@index([isActive, sortOrder])
  @@map("specializations")
}
```

### Step 5.5 — `doctors`

```prisma
model Doctor {
  id                 String             @id @default(uuid()) @db.Uuid
  userId             String             @unique @map("user_id") @db.Uuid
  fullName           String             @map("full_name")
  profilePhoto       String?            @map("profile_photo")
  registrationNumber String             @unique @map("registration_number")
  qualification      String
  experienceYears    Int                @default(0) @map("experience_years")
  bio                String?
  languages          String[]           @default([])
  consultationFee    Int                @map("consultation_fee")   // minor units
  currency           String             @default("INR")
  clinicName         String?            @map("clinic_name")
  clinicAddress      String?            @map("clinic_address")
  clinicLat          Decimal?           @map("clinic_lat") @db.Decimal(9, 6)
  clinicLng          Decimal?           @map("clinic_lng") @db.Decimal(9, 6)
  consultationTypes  ConsultationType[] @default([IN_PERSON]) @map("consultation_types")
  verificationStatus VerificationStatus @default(PENDING) @map("verification_status")
  rejectionReason    String?            @map("rejection_reason")
  reviewedBy         String?            @map("reviewed_by") @db.Uuid
  reviewedAt         DateTime?          @map("reviewed_at")
  ratingAvg          Decimal            @default(0) @map("rating_avg") @db.Decimal(3, 2)
  ratingCount        Int                @default(0) @map("rating_count")
  isActive           Boolean            @default(true) @map("is_active")
  createdAt          DateTime           @default(now()) @map("created_at")
  updatedAt          DateTime           @updatedAt @map("updated_at")
  deletedAt          DateTime?          @map("deleted_at")

  user            User                 @relation(fields: [userId], references: [id])
  specializations DoctorSpecialization[]
  availabilities  DoctorAvailability[]
  leaves          DoctorLeave[]
  blockedSlots    DoctorBlockedSlot[]
  appointments    Appointment[]
  payments        Payment[]
  prescriptions   Prescription[]
  reviews         Review[]
  earnings        DoctorEarning[]
  documents       DoctorDocument[]

  @@index([verificationStatus])
  @@index([isActive, verificationStatus])
  @@map("doctors")
}
```

**Key rules:**
- `verificationStatus` must equal `VERIFIED` and `isActive = true` before a doctor is bookable.
- `registrationNumber` is globally unique.

### Step 5.6 — `doctor_specializations`

```prisma
model DoctorSpecialization {
  id               String   @id @default(uuid()) @db.Uuid
  doctorId         String   @map("doctor_id") @db.Uuid
  specializationId String   @map("specialization_id") @db.Uuid
  isPrimary        Boolean  @default(false) @map("is_primary")
  createdAt        DateTime @default(now()) @map("created_at")

  doctor         Doctor         @relation(fields: [doctorId], references: [id])
  specialization Specialization @relation(fields: [specializationId], references: [id])

  @@unique([doctorId, specializationId])
  @@map("doctor_specializations")
}
```

### Step 5.7 — `doctor_documents`

```prisma
model DoctorDocument {
  id         String             @id @default(uuid()) @db.Uuid
  doctorId   String             @map("doctor_id") @db.Uuid
  type       String             // CERTIFICATE, ID_PROOF, LICENSE
  fileKey    String             @map("file_key")     // private object storage key
  mimeType   String             @map("mime_type")
  sizeBytes  Int                @map("size_bytes")
  status     VerificationStatus @default(PENDING)
  createdAt  DateTime           @default(now()) @map("created_at")

  doctor Doctor @relation(fields: [doctorId], references: [id])

  @@index([doctorId, status])
  @@map("doctor_documents")
}
```

### Step 5.8 — `refresh_sessions` (token rotation / revocation)

```prisma
model RefreshSession {
  id        String    @id @default(uuid()) @db.Uuid
  userId    String    @map("user_id") @db.Uuid
  tokenHash String    @unique @map("token_hash")
  userAgent String?   @map("user_agent")
  ip        String?
  expiresAt DateTime  @map("expires_at")
  revokedAt DateTime? @map("revoked_at")
  createdAt DateTime  @default(now()) @map("created_at")

  user User @relation(fields: [userId], references: [id])

  @@index([userId, revokedAt])
  @@map("refresh_sessions")
}
```

---

## 6. Database Schema — Scheduling Tables

### Step 6.1 — `doctor_availability` (weekly recurring schedule)

```prisma
enum DayOfWeek {
  MONDAY
  TUESDAY
  WEDNESDAY
  THURSDAY
  FRIDAY
  SATURDAY
  SUNDAY
}

model DoctorAvailability {
  id           String    @id @default(uuid()) @db.Uuid
  doctorId     String    @map("doctor_id") @db.Uuid
  dayOfWeek    DayOfWeek @map("day_of_week")
  startTime    String    @map("start_time")   // "09:00" in doctor timezone
  endTime      String    @map("end_time")     // "13:00"
  breakStart   String?   @map("break_start")
  breakEnd     String?   @map("break_end")
  slotDuration Int       @default(20) @map("slot_duration") // minutes
  timezone     String    @default("Asia/Kolkata")
  isActive     Boolean   @default(true) @map("is_active")
  createdAt    DateTime  @default(now()) @map("created_at")
  updatedAt    DateTime  @updatedAt @map("updated_at")

  doctor Doctor @relation(fields: [doctorId], references: [id])

  @@index([doctorId, dayOfWeek])
  @@map("doctor_availability")
}
```

> Times are stored as local wall-clock `HH:mm` strings plus a `timezone`. The Availability Engine converts them to UTC when producing slot instants.

### Step 6.2 — `doctor_leaves`

```prisma
enum LeaveStatus {
  REQUESTED
  APPROVED
  CANCELLED
  REJECTED
}

model DoctorLeave {
  id             String      @id @default(uuid()) @db.Uuid
  doctorId       String      @map("doctor_id") @db.Uuid
  leaveStart     DateTime    @map("leave_start")
  leaveEnd       DateTime    @map("leave_end")
  reason         String?
  status         LeaveStatus @default(APPROVED)
  affectsBooked  Boolean     @default(false) @map("affects_booked")
  createdAt      DateTime    @default(now()) @map("created_at")
  updatedAt      DateTime    @updatedAt @map("updated_at")

  doctor Doctor @relation(fields: [doctorId], references: [id])

  @@index([doctorId, leaveStart, leaveEnd])
  @@map("doctor_leaves")
}
```

### Step 6.3 — `doctor_blocked_slots`

```prisma
model DoctorBlockedSlot {
  id          String   @id @default(uuid()) @db.Uuid
  doctorId    String   @map("doctor_id") @db.Uuid
  blockDate   DateTime @map("block_date") @db.Date
  startTime   String   @map("start_time")
  endTime     String   @map("end_time")
  reason      String?
  createdAt   DateTime @default(now()) @map("created_at")

  doctor Doctor @relation(fields: [doctorId], references: [id])

  @@index([doctorId, blockDate])
  @@map("doctor_blocked_slots")
}
```

---

## 7. Database Schema — Appointment / Payment Tables

### Step 7.1 — `appointment_holds` (temporary slot reservation)

```prisma
enum HoldStatus {
  ACTIVE
  CONSUMED
  EXPIRED
  RELEASED
}

model AppointmentHold {
  id             String     @id @default(uuid()) @db.Uuid
  doctorId       String     @map("doctor_id") @db.Uuid
  patientId      String     @map("patient_id") @db.Uuid
  appointmentDate DateTime  @map("appointment_date") @db.Date
  startTime      String     @map("start_time")
  endTime        String     @map("end_time")
  timezone       String     @default("Asia/Kolkata")
  consultationType ConsultationType @map("consultation_type")
  status         HoldStatus @default(ACTIVE)
  holdExpiresAt  DateTime   @map("hold_expires_at")
  createdAt      DateTime   @default(now()) @map("created_at")

  @@index([doctorId, appointmentDate, startTime])
  @@index([status, holdExpiresAt])
  @@map("appointment_holds")
}
```

### Step 7.2 — `appointments`

```prisma
enum AppointmentStatus {
  PENDING_PAYMENT
  CONFIRMED
  CANCELLED_BY_PATIENT
  CANCELLED_BY_DOCTOR
  RESCHEDULED
  COMPLETED
  NO_SHOW
  EXPIRED
}

model Appointment {
  id                 String            @id @default(uuid()) @db.Uuid
  patientId          String            @map("patient_id") @db.Uuid
  doctorId           String            @map("doctor_id") @db.Uuid
  specializationId   String?           @map("specialization_id") @db.Uuid
  appointmentDate    DateTime          @map("appointment_date") @db.Date
  startTime          String            @map("start_time")
  endTime            String            @map("end_time")
  timezone           String            @default("Asia/Kolkata")
  consultationType   ConsultationType  @map("consultation_type")
  status             AppointmentStatus @default(PENDING_PAYMENT)
  reason             String?
  fee                Int               // minor units
  discountAmount     Int               @default(0) @map("discount_amount")
  payableAmount      Int               @map("payable_amount")
  currency           String            @default("INR")
  couponId           String?           @map("coupon_id") @db.Uuid
  meetingUrl         String?           @map("meeting_url")
  notes              String?
  cancellationReason String?           @map("cancellation_reason")
  cancelledBy        String?           @map("cancelled_by") @db.Uuid
  cancelledAt        DateTime?         @map("cancelled_at")
  rescheduledFromId  String?           @map("rescheduled_from_id") @db.Uuid
  completedAt        DateTime?         @map("completed_at")
  createdAt          DateTime          @default(now()) @map("created_at")
  updatedAt          DateTime          @updatedAt @map("updated_at")

  patient        Patient         @relation(fields: [patientId], references: [id])
  doctor         Doctor          @relation(fields: [doctorId], references: [id])
  specialization Specialization? @relation(fields: [specializationId], references: [id])
  coupon         Coupon?         @relation(fields: [couponId], references: [id])
  payment        Payment?
  refunds        Refund[]
  prescription   Prescription?
  review         Review?
  records        MedicalRecord[]
  complaints     Complaint[]

  // Partial unique index enforced via raw migration (see §10.2)
  @@index([doctorId, appointmentDate, startTime])
  @@index([patientId, appointmentDate])
  @@index([status])
  @@index([doctorId, status])
  @@map("appointments")
}
```

### Step 7.3 — `payments`

```prisma
enum PaymentStatus {
  CREATED
  PENDING
  SUCCESS
  FAILED
  REFUND_PENDING
  REFUNDED
  PARTIALLY_REFUNDED
}

model Payment {
  id            String        @id @default(uuid()) @db.Uuid
  appointmentId String?       @unique @map("appointment_id") @db.Uuid
  patientId     String        @map("patient_id") @db.Uuid
  doctorId      String?       @map("doctor_id") @db.Uuid
  gateway       String
  orderId       String        @unique @map("order_id")
  transactionId String?       @map("transaction_id")
  amount        Int
  currency      String        @default("INR")
  status        PaymentStatus @default(CREATED)
  gatewayPayload Json?        @map("gateway_payload")
  paidAt        DateTime?     @map("paid_at")
  createdAt     DateTime      @default(now()) @map("created_at")
  updatedAt     DateTime      @updatedAt @map("updated_at")

  appointment   Appointment? @relation(fields: [appointmentId], references: [id])
  patient       Patient      @relation(fields: [patientId], references: [id])
  doctor        Doctor?      @relation(fields: [doctorId], references: [id])
  refunds       Refund[]
  earning       DoctorEarning?

  @@index([status])
  @@index([transactionId])
  @@index([patientId])
  @@map("payments")
}
```

### Step 7.4 — `payment_webhook_events` (idempotency)

```prisma
model PaymentWebhookEvent {
  id          String   @id @default(uuid()) @db.Uuid
  gateway     String
  eventId     String   @unique @map("event_id")
  eventType   String   @map("event_type")
  payload     Json
  processedAt DateTime @default(now()) @map("processed_at")

  @@map("payment_webhook_events")
}
```

### Step 7.5 — `refunds`

```prisma
enum RefundStatus {
  PENDING
  PROCESSING
  SUCCESS
  FAILED
}

model Refund {
  id            String       @id @default(uuid()) @db.Uuid
  paymentId     String       @map("payment_id") @db.Uuid
  appointmentId String?      @map("appointment_id") @db.Uuid
  amount        Int
  currency      String       @default("INR")
  reason        String?
  status        RefundStatus @default(PENDING)
  idempotencyKey String      @unique @map("idempotency_key")
  gatewayRefundId String?    @map("gateway_refund_id")
  gatewayResponse Json?      @map("gateway_response")
  requestedAt   DateTime     @default(now()) @map("requested_at")
  processedAt   DateTime?    @map("processed_at")

  payment     Payment      @relation(fields: [paymentId], references: [id])
  appointment Appointment? @relation(fields: [appointmentId], references: [id])

  @@index([paymentId, status])
  @@map("refunds")
}
```

### Step 7.6 — `doctor_earnings`

```prisma
enum PayoutStatus {
  PENDING
  PROCESSING
  PAID
  FAILED
  ON_HOLD
}

model DoctorEarning {
  id           String       @id @default(uuid()) @db.Uuid
  doctorId     String       @map("doctor_id") @db.Uuid
  paymentId    String       @unique @map("payment_id") @db.Uuid
  appointmentId String      @map("appointment_id") @db.Uuid
  grossAmount  Int          @map("gross_amount")
  platformFee  Int          @map("platform_fee")
  taxAmount    Int          @default(0) @map("tax_amount")
  doctorAmount Int          @map("doctor_amount")
  currency     String       @default("INR")
  payoutStatus PayoutStatus @default(PENDING) @map("payout_status")
  paidAt       DateTime?    @map("paid_at")
  createdAt    DateTime     @default(now()) @map("created_at")

  doctor Doctor @relation(fields: [doctorId], references: [id])
  payment Payment @relation(fields: [paymentId], references: [id])

  @@index([doctorId, payoutStatus])
  @@map("doctor_earnings")
}
```

---

## 8. Database Schema — Healthcare / Support Tables

### Step 8.1 — `prescriptions` + `prescription_items`

```prisma
model Prescription {
  id           String    @id @default(uuid()) @db.Uuid
  appointmentId String   @unique @map("appointment_id") @db.Uuid
  doctorId     String    @map("doctor_id") @db.Uuid
  patientId    String    @map("patient_id") @db.Uuid
  diagnosis    String?
  instructions String?
  followUpDate DateTime? @map("follow_up_date") @db.Date
  isPublished  Boolean   @default(false) @map("is_published")
  createdAt    DateTime  @default(now()) @map("created_at")
  updatedAt    DateTime  @updatedAt @map("updated_at")

  appointment Appointment        @relation(fields: [appointmentId], references: [id])
  doctor      Doctor             @relation(fields: [doctorId], references: [id])
  patient     Patient            @relation(fields: [patientId], references: [id])
  items       PrescriptionItem[]

  @@index([patientId])
  @@index([doctorId])
  @@map("prescriptions")
}

model PrescriptionItem {
  id             String  @id @default(uuid()) @db.Uuid
  prescriptionId String  @map("prescription_id") @db.Uuid
  medicineName   String  @map("medicine_name")
  dosage         String?
  frequency      String?
  duration       String?
  route          String?
  instructions   String?

  prescription Prescription @relation(fields: [prescriptionId], references: [id], onDelete: Cascade)

  @@map("prescription_items")
}
```

### Step 8.2 — `medical_records`

```prisma
enum RecordType {
  CONSULTATION
  PRESCRIPTION
  LAB_REPORT
  MEDICAL_DOCUMENT
  DIAGNOSIS
}

model MedicalRecord {
  id            String     @id @default(uuid()) @db.Uuid
  patientId     String     @map("patient_id") @db.Uuid
  doctorId      String?    @map("doctor_id") @db.Uuid
  appointmentId String?    @map("appointment_id") @db.Uuid
  type          RecordType
  title         String
  fileKey       String?    @map("file_key")
  notes         String?
  createdAt     DateTime   @default(now()) @map("created_at")

  patient     Patient      @relation(fields: [patientId], references: [id])
  appointment Appointment? @relation(fields: [appointmentId], references: [id])

  @@index([patientId, type])
  @@map("medical_records")
}
```

### Step 8.3 — `reviews`

```prisma
enum ReviewStatus {
  VISIBLE
  HIDDEN
  REPORTED
  REMOVED
}

model Review {
  id            String       @id @default(uuid()) @db.Uuid
  appointmentId String       @unique @map("appointment_id") @db.Uuid
  patientId     String       @map("patient_id") @db.Uuid
  doctorId      String       @map("doctor_id") @db.Uuid
  rating        Int
  comment       String?
  status        ReviewStatus @default(VISIBLE)
  doctorReply   String?      @map("doctor_reply")
  reportedAt    DateTime?    @map("reported_at")
  reportReason  String?      @map("report_reason")
  createdAt     DateTime     @default(now()) @map("created_at")
  updatedAt     DateTime     @updatedAt @map("updated_at")

  appointment Appointment @relation(fields: [appointmentId], references: [id])
  patient     Patient     @relation(fields: [patientId], references: [id])
  doctor      Doctor      @relation(fields: [doctorId], references: [id])

  @@index([doctorId, status])
  @@map("reviews")
}
```

### Step 8.4 — `complaints`

```prisma
enum ComplaintStatus {
  OPEN
  IN_PROGRESS
  RESOLVED
  REJECTED
}

enum ComplaintPriority {
  LOW
  MEDIUM
  HIGH
  URGENT
}

model Complaint {
  id            String            @id @default(uuid()) @db.Uuid
  createdBy     String            @map("created_by") @db.Uuid
  appointmentId String?           @map("appointment_id") @db.Uuid
  subject       String
  description   String
  priority      ComplaintPriority @default(MEDIUM)
  status        ComplaintStatus   @default(OPEN)
  assignedAdmin String?           @map("assigned_admin") @db.Uuid
  resolution    String?
  createdAt     DateTime          @default(now()) @map("created_at")
  updatedAt     DateTime          @updatedAt @map("updated_at")

  creator     User         @relation("ComplaintCreator", fields: [createdBy], references: [id])
  appointment Appointment? @relation(fields: [appointmentId], references: [id])

  @@index([status, priority])
  @@map("complaints")
}
```

### Step 8.5 — `notifications` + `notification_deliveries`

```prisma
enum NotificationChannel {
  IN_APP
  EMAIL
  PUSH
  SMS
}

model Notification {
  id        String   @id @default(uuid()) @db.Uuid
  userId    String   @map("user_id") @db.Uuid
  type      String
  title     String
  message   String
  data      Json?
  readAt    DateTime? @map("read_at")
  createdAt DateTime @default(now()) @map("created_at")

  user        User                    @relation(fields: [userId], references: [id])
  deliveries  NotificationDelivery[]

  @@index([userId, readAt])
  @@map("notifications")
}

enum DeliveryStatus {
  QUEUED
  SENT
  FAILED
}

model NotificationDelivery {
  id             String            @id @default(uuid()) @db.Uuid
  notificationId String            @map("notification_id") @db.Uuid
  channel        NotificationChannel
  status         DeliveryStatus    @default(QUEUED)
  attempts       Int               @default(0)
  sentAt         DateTime?         @map("sent_at")
  error          String?

  notification Notification @relation(fields: [notificationId], references: [id], onDelete: Cascade)

  @@index([channel, status])
  @@map("notification_deliveries")
}
```

### Step 8.6 — `coupons` + `coupon_redemptions`

```prisma
enum DiscountType {
  FLAT
  PERCENT
}

model Coupon {
  id               String       @id @default(uuid()) @db.Uuid
  code             String       @unique
  discountType     DiscountType @map("discount_type")
  discountValue    Int          @map("discount_value")  // percent (0-100) or minor units
  minimumOrder     Int          @default(0) @map("minimum_order")
  maximumDiscount  Int?         @map("maximum_discount")
  usageLimit       Int?         @map("usage_limit")
  perUserLimit     Int          @default(1) @map("per_user_limit")
  usedCount        Int          @default(0) @map("used_count")
  startAt          DateTime     @map("start_at")
  expiresAt        DateTime     @map("expires_at")
  specializationId String?      @map("specialization_id") @db.Uuid
  isActive         Boolean      @default(true) @map("is_active")
  createdAt        DateTime     @default(now()) @map("created_at")
  updatedAt        DateTime     @updatedAt @map("updated_at")
  deletedAt        DateTime?    @map("deleted_at")

  specialization Specialization?     @relation(fields: [specializationId], references: [id])
  redemptions    CouponRedemption[]
  appointments   Appointment[]

  @@index([code, isActive])
  @@map("coupons")
}

model CouponRedemption {
  id            String   @id @default(uuid()) @db.Uuid
  couponId      String   @map("coupon_id") @db.Uuid
  userId        String   @map("user_id") @db.Uuid
  appointmentId String   @map("appointment_id") @db.Uuid
  amount        Int
  createdAt     DateTime @default(now()) @map("created_at")

  coupon Coupon @relation(fields: [couponId], references: [id])

  @@unique([couponId, appointmentId])
  @@index([couponId, userId])
  @@map("coupon_redemptions")
}
```

---

## 9. Database Schema — Admin / RBAC / Audit Tables

### Step 9.1 — `admin_users`, `admin_roles`, `admin_permissions`, `role_permissions`

```prisma
model AdminUser {
  id         String   @id @default(uuid()) @db.Uuid
  userId     String   @unique @map("user_id") @db.Uuid
  fullName   String   @map("full_name")
  roleId     String   @map("role_id") @db.Uuid
  isActive   Boolean  @default(true) @map("is_active")
  createdAt  DateTime @default(now()) @map("created_at")
  updatedAt  DateTime @updatedAt @map("updated_at")

  user User      @relation(fields: [userId], references: [id])
  role AdminRole @relation(fields: [roleId], references: [id])

  @@map("admin_users")
}

model AdminRole {
  id        String   @id @default(uuid()) @db.Uuid
  name      String   @unique            // e.g. SUPER_ADMIN, OPERATIONS, FINANCE, SUPPORT
  createdAt DateTime @default(now()) @map("created_at")

  admins      AdminUser[]
  permissions RolePermission[]

  @@map("admin_roles")
}

model AdminPermission {
  id        String   @id @default(uuid()) @db.Uuid
  code      String   @unique            // users.read, doctors.verify, payments.refund ...
  createdAt DateTime @default(now()) @map("created_at")

  roles RolePermission[]

  @@map("admin_permissions")
}

model RolePermission {
  id           String @id @default(uuid()) @db.Uuid
  roleId       String @map("role_id") @db.Uuid
  permissionId String @map("permission_id") @db.Uuid

  role       AdminRole       @relation(fields: [roleId], references: [id])
  permission AdminPermission @relation(fields: [permissionId], references: [id])

  @@unique([roleId, permissionId])
  @@map("role_permissions")
}
```

### Step 9.2 — `audit_logs` (append-only)

```prisma
model AuditLog {
  id         String   @id @default(uuid()) @db.Uuid
  actorId    String?  @map("actor_id") @db.Uuid
  actorRole  UserRole? @map("actor_role")
  action     String                     // DOCTOR_APPROVED, USER_SUSPENDED...
  resource   String                     // doctor_101, user_55
  resourceId String?  @map("resource_id")
  oldValue   Json?    @map("old_value")
  newValue   Json?    @map("new_value")
  ip         String?
  userAgent  String?  @map("user_agent")
  createdAt  DateTime @default(now()) @map("created_at")

  actor User? @relation(fields: [actorId], references: [id])

  @@index([actorId, createdAt])
  @@index([action, createdAt])
  @@map("audit_logs")
}
```

### Step 9.3 — `system_settings`, `cms_content`

```prisma
model SystemSetting {
  id          String   @id @default(uuid()) @db.Uuid
  key         String   @unique
  value       Json
  updatedBy   String?  @map("updated_by") @db.Uuid
  updatedAt   DateTime @updatedAt @map("updated_at")

  @@map("system_settings")
}

enum CmsStatus {
  DRAFT
  PUBLISHED
  ARCHIVED
}

model CmsContent {
  id        String    @id @default(uuid()) @db.Uuid
  slug      String    @unique
  title     String
  body      String
  status    CmsStatus @default(DRAFT)
  updatedBy String?   @map("updated_by") @db.Uuid
  createdAt DateTime  @default(now()) @map("created_at")
  updatedAt DateTime  @updatedAt @map("updated_at")

  @@map("cms_content")
}
```

### Step 9.4 — `email_verification_tokens`, `password_reset_tokens`

```prisma
model PasswordResetToken {
  id        String    @id @default(uuid()) @db.Uuid
  userId    String    @map("user_id") @db.Uuid
  tokenHash String    @unique @map("token_hash")
  expiresAt DateTime  @map("expires_at")
  usedAt    DateTime? @map("used_at")
  createdAt DateTime  @default(now()) @map("created_at")

  @@index([userId])
  @@map("password_reset_tokens")
}

model EmailVerificationToken {
  id        String    @id @default(uuid()) @db.Uuid
  userId    String    @map("user_id") @db.Uuid
  tokenHash String    @unique @map("token_hash")
  expiresAt DateTime  @map("expires_at")
  usedAt    DateTime? @map("used_at")
  createdAt DateTime  @default(now()) @map("created_at")

  @@index([userId])
  @@map("email_verification_tokens")
}
```

---

## 10. Constraints, Indexes & Migrations

### Step 10.1 — Generate migration

```bash
npx prisma migrate dev --name init
```

### Step 10.2 — Critical: partial unique index for double-booking (PostgreSQL)

Prisma cannot express partial unique indexes natively, so add a raw SQL migration:

```bash
npx prisma migrate dev --create-only --name booking_unique_index
```

Edit the generated SQL file:

```sql
-- One active booking per (doctor, date, start_time).
-- Cancelled / expired / rescheduled rows are excluded so the slot frees up.
CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_booking
ON appointments (doctor_id, appointment_date, start_time)
WHERE status IN ('PENDING_PAYMENT', 'CONFIRMED');
```

Apply:

```bash
npx prisma migrate dev
```

**Why this works:** If two concurrent inserts target the same doctor/date/start and both are active, PostgreSQL rejects the second insert with a unique-violation (`23505`). The service maps this to `SLOT_UNAVAILABLE` (HTTP 409). This is the database-level guarantee required by doc §20.

### Step 10.3 — Recommended additional indexes

```prisma
// Users
@@index([email])
@@index([phone])

// Doctors
@@index([verificationStatus])
@@index([isActive, verificationStatus])

// Availability
@@index([doctorId, dayOfWeek])

// Appointments
@@index([doctorId, appointmentDate])
@@index([patientId, appointmentDate])
@@index([status])

// Payments
@@index([status])
@@index([transactionId])

// Notifications
@@index([userId, readAt])

// Reviews
@@index([doctorId, status])

// Complaints
@@index([status, priority])

// Audit
@@index([actorId, createdAt])
```

### Step 10.4 — Seed script (`prisma/seed.ts`)

```ts
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  // Super admin role + permissions
  const perms = [
    'dashboard.read','users.read','users.write','users.suspend',
    'doctors.read','doctors.verify','doctors.reject','doctors.suspend',
    'specializations.read','specializations.write',
    'appointments.read','appointments.manage','appointments.cancel','appointments.reschedule',
    'payments.read','payments.refund',
    'reviews.read','reviews.moderate',
    'complaints.read','complaints.manage',
    'coupons.read','coupons.write',
    'reports.read','reports.export',
    'cms.read','cms.write','settings.read','settings.write',
    'admins.read','admins.write','audit_logs.read',
  ];

  const role = await prisma.adminRole.upsert({
    where: { name: 'SUPER_ADMIN' },
    update: {},
    create: { name: 'SUPER_ADMIN' },
  });

  for (const code of perms) {
    const p = await prisma.adminPermission.upsert({
      where: { code },
      update: {},
      create: { code },
    });
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: role.id, permissionId: p.id } },
      update: {},
      create: { roleId: role.id, permissionId: p.id },
    });
  }

  // Seed specializations
  const specs = ['Cardiology','Dermatology','Neurology','Pediatrics','Orthopedics',
    'Gynecology','ENT','Dentistry','General Medicine','Psychiatry',
    'Ophthalmology','Urology'];
  for (const name of specs) {
    await prisma.specialization.upsert({
      where: { name },
      update: {},
      create: { name, slug: name.toLowerCase().replace(/\s+/g, '-') },
    });
  }

  // Super admin user
  const email = 'superadmin@example.com';
  const existing = await prisma.user.findUnique({ where: { email } });
  if (!existing) {
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: await argon2.hash('ChangeMe123!'),
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
        emailVerified: true,
      },
    });
    await prisma.adminUser.create({
      data: { userId: user.id, fullName: 'Super Admin', roleId: role.id },
    });
  }
}

main().finally(() => prisma.$disconnect());
```

Run: `npx prisma db seed`.

---

## 11. API Response Standard & Error Handling

### Step 11.1 — Typed response helpers (`src/utils/response.ts`)

```ts
import type { Response } from 'express';

export const ok = (res: Response, message: string, data: unknown = null, status = 200) =>
  res.status(status).json({ success: true, message, data });

export const fail = (res: Response, status: number, message: string, code: string, errors: unknown[] = []) =>
  res.status(status).json({ success: false, message, code, errors });
```

### Step 11.2 — `AppError` + codes (`src/utils/errors.ts`)

```ts
export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
    public errors: unknown[] = [],
  ) {
    super(message);
  }
}

export const Errors = {
  invalidCredentials: () => new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password'),
  accountSuspended:   () => new AppError(403, 'ACCOUNT_SUSPENDED', 'Account is suspended'),
  forbidden:          () => new AppError(403, 'FORBIDDEN', 'You do not have permission'),
  notFound:  (w: string) => new AppError(404, 'NOT_FOUND', `${w} not found`),
  doctorNotVerified:  () => new AppError(403, 'DOCTOR_NOT_VERIFIED', 'Doctor is not verified'),
  slotUnavailable:    () => new AppError(409, 'SLOT_UNAVAILABLE', 'Selected slot is no longer available'),
  invalidTransition:  () => new AppError(409, 'INVALID_STATUS_TRANSITION', 'Invalid status transition'),
  paymentFailed:      () => new AppError(400, 'PAYMENT_FAILED', 'Payment failed'),
  refundFailed:       () => new AppError(400, 'REFUND_FAILED', 'Refund failed'),
  validation: (e: unknown[]) => new AppError(422, 'VALIDATION_ERROR', 'Validation failed', e),
};
```

### Step 11.3 — Global error middleware (`src/middleware/errorHandler.ts`)

```ts
import { Prisma } from '@prisma/client';
import type { ErrorRequestHandler } from 'express';
import { AppError } from '../utils/errors';
import { logger } from '../config/logger';

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false, message: err.message, code: err.code, errors: err.errors,
    });
  }

  // Map DB constraint errors to safe codes
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const target = (err.meta?.target as string[])?.join(',') ?? 'field';
      return res.status(409).json({
        success: false, message: `Duplicate value for ${target}`,
        code: 'CONFLICT', errors: [],
      });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({
        success: false, message: 'Resource not found', code: 'NOT_FOUND', errors: [],
      });
    }
  }

  logger.error({ err }, 'Unhandled error');
  return res.status(500).json({
    success: false, message: 'Internal server error', code: 'INTERNAL_ERROR', errors: [],
  });
};
```

---

## 12. Validation Strategy

### Step 12.1 — Validation middleware (`src/middleware/validate.ts`)

```ts
import type { RequestHandler } from 'express';
import { ZodSchema } from 'zod';
import { Errors } from '../utils/errors';

type Target = 'body' | 'query' | 'params';

export const validate = (schema: ZodSchema, target: Target = 'body'): RequestHandler =>
  (req, _res, next) => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      return next(Errors.validation(result.error.issues));
    }
    req[target] = result.data as never;
    next();
  };
```

### Step 12.2 — Example Zod schema (`src/validators/appointment.schema.ts`)

```ts
import { z } from 'zod';

export const createAppointmentSchema = z.object({
  doctorId: z.string().uuid(),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  consultationType: z.enum(['IN_PERSON', 'VIDEO', 'PHONE']),
  reason: z.string().max(500).optional(),
  couponCode: z.string().max(32).optional(),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
```

---

## 13. Authentication Module (Step-by-step)

### Step 13.1 — Token utility (`src/utils/tokens.ts`)

```ts
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { env } from '../config/env';
import type { UserRole } from '@prisma/client';

export interface AccessPayload {
  sub: string;
  role: UserRole;
  profileId?: string;
}

export const signAccess = (payload: AccessPayload) =>
  jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: env.JWT_ACCESS_TTL });

export const verifyAccess = (token: string) =>
  jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessPayload;

export const generateRefreshToken = () => crypto.randomBytes(48).toString('hex');

export const hashToken = (token: string) =>
  crypto.createHash('sha256').update(token).digest('hex');
```

**Token strategy:** short-lived access token in the `Authorization: Bearer` header; long-lived refresh token stored as a hashed row in `refresh_sessions` and set as an HTTP-only cookie.

### Step 13.2 — Auth service — registration

```ts
// src/services/auth.service.ts
import argon2 from 'argon2';
import { prisma } from '../config/prisma';
import { Errors } from '../utils/errors';
import { signAccess, generateRefreshToken, hashToken } from '../utils/tokens';
import { env } from '../config/env';

export const authService = {
  // ---------- PATIENT REGISTRATION ----------
  async registerPatient(input: { fullName: string; email: string; password: string; phone?: string }) {
    const dup = await prisma.user.findFirst({
      where: { OR: [{ email: input.email }, ...(input.phone ? [{ phone: input.phone }] : [])] },
    });
    if (dup) throw Errors.validation([{ path: ['email'], message: 'Account already exists' }]);

    return prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          phone: input.phone,
          passwordHash: await argon2.hash(input.password),
          role: 'PATIENT',
          status: 'PENDING_VERIFICATION',
        },
      });
      await tx.patient.create({
        data: { userId: user.id, fullName: input.fullName },
      });
      // create email verification token + enqueue email job (see §31)
      return user;
    });
  },

  // ---------- DOCTOR REGISTRATION ----------
  async registerDoctor(input: { fullName: string; email: string; password: string; phone?: string }) {
    const dup = await prisma.user.findUnique({ where: { email: input.email } });
    if (dup) throw Errors.validation([{ path: ['email'], message: 'Account already exists' }]);

    return prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          phone: input.phone,
          passwordHash: await argon2.hash(input.password),
          role: 'DOCTOR',
          status: 'PENDING_VERIFICATION',
        },
      });
      const doctor = await tx.doctor.create({
        data: {
          userId: user.id,
          fullName: input.fullName,
          registrationNumber: '',                 // required before verification submit
          qualification: '',
          verificationStatus: 'PENDING',
        },
      });
      // notify admin (enqueue job)
      return { user, doctor };
    });
  },

  // ---------- LOGIN (all roles) ----------
  async login(email: string, password: string, meta: { ip?: string; userAgent?: string }) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw Errors.invalidCredentials();

    if (user.status === 'SUSPENDED') throw Errors.accountSuspended();
    if (user.status === 'DELETED') throw Errors.invalidCredentials();

    const valid = await argon2.verify(user.passwordHash, password);
    if (!valid) throw Errors.invalidCredentials();

    const profileId = user.role === 'PATIENT'
      ? (await prisma.patient.findUnique({ where: { userId: user.id } }))?.id
      : user.role === 'DOCTOR'
      ? (await prisma.doctor.findUnique({ where: { userId: user.id } }))?.id
      : undefined;

    const accessToken = signAccess({ sub: user.id, role: user.role, profileId });
    const refreshToken = generateRefreshToken();

    await prisma.refreshSession.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        ip: meta.ip,
        userAgent: meta.userAgent,
        expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000),
      },
    });
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

    return {
      accessToken,
      refreshToken,
      user: { id: user.id, email: user.email, role: user.role, status: user.status },
    };
  },

  // ---------- REFRESH (rotate) ----------
  async refresh(rawToken: string) {
    const row = await prisma.refreshSession.findUnique({ where: { tokenHash: hashToken(rawToken) } });
    if (!row || row.revokedAt || row.expiresAt < new Date()) throw Errors.invalidCredentials();

    const user = await prisma.user.findUnique({ where: { id: row.userId } });
    if (!user || user.status === 'SUSPENDED' || user.status === 'DELETED') throw Errors.invalidCredentials();

    // rotate: revoke old, issue new
    const newRefresh = generateRefreshToken();
    await prisma.$transaction([
      prisma.refreshSession.update({ where: { id: row.id }, data: { revokedAt: new Date() } }),
      prisma.refreshSession.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(newRefresh),
          expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000),
        },
      }),
    ]);

    return {
      accessToken: signAccess({ sub: user.id, role: user.role }),
      refreshToken: newRefresh,
    };
  },

  // ---------- LOGOUT ----------
  async logout(rawToken: string) {
    await prisma.refreshSession.updateMany({
      where: { tokenHash: hashToken(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  },

  // ---------- PASSWORD RESET (request) ----------
  async requestPasswordReset(email: string) {
    const user = await prisma.user.findUnique({ where: { email } });
    // Do NOT reveal whether the email exists (doc §6.5)
    if (!user) return;
    const token = generateRefreshToken();
    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000), // 30 min
      },
    });
    // enqueue reset email with raw token
  },

  // ---------- PASSWORD RESET (confirm) ----------
  async resetPassword(rawToken: string, newPassword: string) {
    const row = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(rawToken) } });
    if (!row || row.usedAt || row.expiresAt < new Date()) throw Errors.invalidCredentials();

    await prisma.$transaction([
      prisma.user.update({
        where: { id: row.userId },
        data: { passwordHash: await argon2.hash(newPassword) },
      }),
      prisma.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
      // invalidate all sessions after reset
      prisma.refreshSession.updateMany({
        where: { userId: row.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  },
};
```

### Step 13.3 — Auth controller & routes

```ts
// src/controllers/auth.controller.ts
import type { RequestHandler } from 'express';
import { authService } from '../services/auth.service';
import { ok } from '../utils/response';

const REFRESH_COOKIE = 'refresh_token';

export const authController = {
  register: (kind: 'patient' | 'doctor'): RequestHandler => async (req, res, next) => {
    try {
      if (kind === 'patient') await authService.registerPatient(req.body);
      else await authService.registerDoctor(req.body);
      ok(res, 'Registration successful. Please verify your account.', null, 201);
    } catch (e) { next(e); }
  },

  login: (async (req, res, next) => {
    try {
      const result = await authService.login(req.body.email, req.body.password, {
        ip: req.ip, userAgent: req.headers['user-agent'],
      });
      res.cookie(REFRESH_COOKIE, result.refreshToken, {
        httpOnly: true, secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax', maxAge: 30 * 24 * 3600 * 1000, path: '/api/v1/auth',
      });
      ok(res, 'Login successful', { accessToken: result.accessToken, user: result.user });
    } catch (e) { next(e); }
  }) as RequestHandler,

  refresh: (async (req, res, next) => {
    try {
      const raw = req.cookies[REFRESH_COOKIE] ?? req.body.refreshToken;
      const result = await authService.refresh(raw);
      res.cookie(REFRESH_COOKIE, result.refreshToken, {
        httpOnly: true, secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax', maxAge: 30 * 24 * 3600 * 1000, path: '/api/v1/auth',
      });
      ok(res, 'Token refreshed', { accessToken: result.accessToken });
    } catch (e) { next(e); }
  }) as RequestHandler,

  logout: (async (req, res, next) => {
    try {
      const raw = req.cookies[REFRESH_COOKIE];
      if (raw) await authService.logout(raw);
      res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' });
      ok(res, 'Logged out');
    } catch (e) { next(e); }
  }) as RequestHandler,

  forgotPassword: (async (req, res, next) => {
    try { await authService.requestPasswordReset(req.body.email); ok(res, 'If the account exists, a reset link has been sent.'); }
    catch (e) { next(e); }
  }) as RequestHandler,

  resetPassword: (async (req, res, next) => {
    try { await authService.resetPassword(req.body.token, req.body.password); ok(res, 'Password reset successful'); }
    catch (e) { next(e); }
  }) as RequestHandler,
};
```

```ts
// src/routes/auth.routes.ts
import { Router } from 'express';
import { authController } from '../controllers/auth.controller';
import { validate } from '../middleware/validate';
import { authRateLimiter } from '../middleware/rateLimit';
import { registerSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema } from '../validators/auth.schema';

export const authRoutes = Router();

authRoutes.post('/register/patient', authRateLimiter, validate(registerSchema), authController.register('patient'));
authRoutes.post('/register/doctor', authRateLimiter, validate(registerSchema), authController.register('doctor'));
authRoutes.post('/login', authRateLimiter, validate(loginSchema), authController.login);
authRoutes.post('/logout', authController.logout);
authRoutes.post('/refresh', authController.refresh);
authRoutes.post('/forgot-password', authRateLimiter, validate(forgotPasswordSchema), authController.forgotPassword);
authRoutes.post('/reset-password', authRateLimiter, validate(resetPasswordSchema), authController.resetPassword);
```

**Role logic:** `/register/patient` and `/register/doctor` set `users.role` server-side. Client can never self-assign `ADMIN`.

---

## 14. Authorization / RBAC Middleware

### Step 14.1 — `authenticate` (JWT + status check)

```ts
// src/middleware/auth.ts
import type { RequestHandler } from 'express';
import { verifyAccess } from '../utils/tokens';
import { prisma } from '../config/prisma';
import { Errors } from '../utils/errors';

declare global {
  namespace Express {
    interface Request {
      auth?: { userId: string; role: string; profileId?: string; permissions?: string[] };
    }
  }
}

export const authenticate: RequestHandler = async (req, _res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw Errors.invalidCredentials();
    const payload = verifyAccess(header.slice(7));

    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw Errors.invalidCredentials();
    if (user.status === 'SUSPENDED') throw Errors.accountSuspended();
    if (user.status === 'DELETED' || user.status === 'INACTIVE') throw Errors.invalidCredentials();

    req.auth = { userId: user.id, role: user.role, profileId: payload.profileId };
    next();
  } catch (e) { next(e instanceof Error && 'statusCode' in e ? e : Errors.invalidCredentials()); }
};
```

### Step 14.2 — `requireRole` (role-based gate)

```ts
export const requireRole =
  (...roles: string[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.auth || !roles.includes(req.auth.role)) return next(Errors.forbidden());
    next();
  };
```

### Step 14.3 — `requirePermission` (admin permission-based gate)

```ts
// src/middleware/rbac.ts
import type { RequestHandler } from 'express';
import { prisma } from '../config/prisma';
import { Errors } from '../utils/errors';

export const requirePermission =
  (...codes: string[]): RequestHandler =>
  async (req, _res, next) => {
    try {
      if (!req.auth) return next(Errors.forbidden());
      if (req.auth.role === 'SUPER_ADMIN') return next(); // super admin bypass

      const admin = await prisma.adminUser.findUnique({
        where: { userId: req.auth.userId },
        include: { role: { include: { permissions: { include: { permission: true } } } } },
      });
      if (!admin || !admin.isActive) return next(Errors.forbidden());

      const granted = admin.role.permissions.map((rp) => rp.permission.code);
      const allowed = codes.some((c) => granted.includes(c));
      if (!allowed) return next(Errors.forbidden());

      req.auth.permissions = granted;
      next();
    } catch (e) { next(e); }
  };
```

### Step 14.4 — Ownership guard (patient resource access)

```ts
// src/middleware/ownership.ts
import type { RequestHandler } from 'express';
import { prisma } from '../config/prisma';
import { Errors } from '../utils/errors';

// Ensures a patient can only access their own appointment.
export const requireAppointmentAccess: RequestHandler = async (req, _res, next) => {
  try {
    const appointment = await prisma.appointment.findUnique({ where: { id: req.params.id } });
    if (!appointment) throw Errors.notFound('Appointment');

    const { role, userId, profileId } = req.auth!;
    if (role === 'PATIENT' && appointment.patientId !== profileId) throw Errors.forbidden();
    if (role === 'DOCTOR' && appointment.doctorId !== profileId) throw Errors.forbidden();
    // admin access handled by permission middleware on admin routes

    (req as any).appointment = appointment;
    next();
  } catch (e) { next(e); }
};
```

### Step 14.5 — Role matrix (summary)

| Action | PATIENT | DOCTOR | ADMIN | SUPER_ADMIN |
|---|---|---|---|---|
| Register/login | ✔ | ✔ | ✖ (created by admin) | ✖ (seeded) |
| Search doctors | ✔ | ✔ | ✔ | ✔ |
| Create appointment | ✔ | ✖ | ✖ | ✖ |
| Manage own schedule | ✖ | ✔ | ✖ | ✖ |
| Verify doctor | ✖ | ✖ | ✔ (`doctors.verify`) | ✔ |
| Refund payment | ✖ (request only) | ✖ | ✔ (`payments.refund`) | ✔ |
| Manage admin roles | ✖ | ✖ | ✖ | ✔ |
| View any medical record | own only | care-related only | limited + audited | limited + audited |

---

## 15. User Profile Module

### Step 15.1 — Patient profile endpoints

```http
GET   /api/v1/patients/me
PATCH /api/v1/patients/me
```

```ts
// src/services/patient.service.ts
export const patientService = {
  getMe: (patientId: string) => prisma.patient.findUnique({ where: { id: patientId } }),

  updateMe: (patientId: string, data: Partial<{ fullName: string; gender: string; city: string; state: string; country: string; emergencyContact: string; preferredLanguage: string; profilePhoto: string }>) =>
    prisma.patient.update({ where: { id: patientId }, data }),
};
```

Route: `authenticate` + `requireRole('PATIENT')`; use `req.auth.profileId`.

### Step 15.2 — Doctor profile endpoints

```http
GET   /api/v1/doctors/me
PATCH /api/v1/doctors/me
POST  /api/v1/doctors/me/documents
```

Doctors may edit professional fields but **not** `verificationStatus`, `ratingAvg`, or `registrationNumber` after verification (governed via admin).

---

## 16. Specialization Module (Admin)

```http
GET    /api/v1/specializations            (public)
POST   /api/v1/admin/specializations      (specializations.write)
PATCH  /api/v1/admin/specializations/:id  (specializations.write)
DELETE /api/v1/admin/specializations/:id  (specializations.write - soft delete)
```

**Logic:**
- Soft-delete only. Never hard-delete a specialization referenced by doctors (doc §10).
- Public list returns only `isActive = true`, ordered by `sortOrder`.
- Slug auto-generated from name and must be unique.

---

## 17. Doctor Registration & Verification Module

### Step 17.1 — Doctor completes profile & submits documents

```http
PATCH  /api/v1/doctors/me            (DOCTOR) — set registrationNumber, qualification, fee, clinic, etc.
POST   /api/v1/doctors/me/documents  (DOCTOR) — upload certificate/ID (multipart)
POST   /api/v1/doctors/me/submit     (DOCTOR) — sets verificationStatus = PENDING
```

Validation before submit:
- `registrationNumber` non-empty and unique.
- At least one specialization linked.
- At least one required document uploaded.

### Step 17.2 — Admin review flow (doc §9)

```http
GET  /api/v1/admin/doctors/pending           (doctors.read)
POST /api/v1/admin/doctors/:id/approve       (doctors.verify)
POST /api/v1/admin/doctors/:id/reject        (doctors.reject)
POST /api/v1/admin/doctors/:id/suspend       (doctors.suspend)
```

```ts
// src/services/doctor.service.ts (excerpt)
async approveDoctor(adminId: string, doctorId: string) {
  return prisma.$transaction(async (tx) => {
    const doctor = await tx.doctor.update({
      where: { id: doctorId },
      data: { verificationStatus: 'VERIFIED', reviewedBy: adminId, reviewedAt: new Date(), rejectionReason: null },
    });
    await tx.auditLog.create({
      data: { actorId: adminId, action: 'DOCTOR_APPROVED', resource: `doctor_${doctorId}`, resourceId: doctorId },
    });
    // enqueue DOCTOR_VERIFIED notification to doctor's user
    return doctor;
  });
}

async rejectDoctor(adminId: string, doctorId: string, reason: string) {
  return prisma.$transaction(async (tx) => {
    const doctor = await tx.doctor.update({
      where: { id: doctorId },
      data: { verificationStatus: 'REJECTED', rejectionReason: reason, reviewedBy: adminId, reviewedAt: new Date() },
    });
    await tx.auditLog.create({
      data: { actorId: adminId, action: 'DOCTOR_REJECTED', resource: `doctor_${doctorId}`, resourceId: doctorId, newValue: { reason } },
    });
    return doctor;
  });
}
```

**Resubmission:** a `REJECTED` doctor updates documents and calls `/submit` again → `PENDING`.

**Bookable gate:** only `verificationStatus = VERIFIED` and `isActive = true` doctors are searchable/bookable.

---

## 18. Doctor Schedule Module

### Step 18.1 — Weekly availability

```http
GET    /api/v1/doctors/me/availability
POST   /api/v1/doctors/me/availability
PATCH  /api/v1/doctors/me/availability/:id
DELETE /api/v1/doctors/me/availability/:id
```

Validation:
- `startTime < endTime`; optional `breakStart/breakEnd` inside the range.
- `slotDuration` divides evenly into session length or the remainder is dropped.
- Prevent overlapping availability rows for the same doctor + day.

### Step 18.2 — Leaves

```http
POST   /api/v1/doctors/me/leaves
GET    /api/v1/doctors/me/leaves
DELETE /api/v1/doctors/me/leaves/:id
```

**Leave policy (doc §13) — configurable via system setting `leave_policy`:**
- `PREVENT` (Option A): refuse leave if it overlaps existing CONFIRMED appointments.
- `AUTO_FLAG` (Option B): allow leave and flag overlapping appointments for rescheduling (set `affectsBooked = true`, notify patient & admin).

```ts
async createLeave(doctorId: string, dto: { leaveStart: Date; leaveEnd: Date; reason?: string }) {
  const policy = await getSetting('leave_policy', 'PREVENT');

  const overlaps = await prisma.appointment.count({
    where: {
      doctorId,
      status: { in: ['CONFIRMED', 'PENDING_PAYMENT'] },
      appointmentDate: { gte: dto.leaveStart, lte: dto.leaveEnd },
    },
  });

  if (overlaps > 0 && policy === 'PREVENT') {
    throw new AppError(409, 'LEAVE_CONFLICT', 'Existing appointments overlap this leave period');
  }

  return prisma.$transaction(async (tx) => {
    const leave = await tx.doctorLeave.create({
      data: { doctorId, leaveStart: dto.leaveStart, leaveEnd: dto.leaveEnd, reason: dto.reason, affectsBooked: overlaps > 0 },
    });
    if (overlaps > 0) {
      // enqueue job: notify patients + admin and flag appointments for reschedule
    }
    return leave;
  });
}
```

> **Build note:** `getSetting` is defined in `src/services/settings.service.ts` (§34). Create it as soon as you start §18 — a version that reads `prisma.systemSetting` and returns the `fallback` on a miss is enough until the §34 settings endpoints land.

### Step 18.3 — Blocked slots

```http
POST   /api/v1/doctors/me/blocked-slots
GET    /api/v1/doctors/me/blocked-slots
DELETE /api/v1/doctors/me/blocked-slots/:id
```

Blocked slots must never be emitted by the Availability Engine.

---

## 19. Availability Engine

The engine produces bookable slots from the schedule, then subtracts leave, blocks, holds, and existing bookings (doc §15, §16).

### Step 19.1 — Slot generator utility (`src/utils/slots.ts`)

```ts
import { env } from '../config/env';

export interface Interval { start: string; end: string } // "HH:mm"

const toMinutes = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
const toHHmm = (mins: number) =>
  `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

// Generate fixed-length slots between start and end, excluding breaks.
export function generateSlots(start: string, end: string, duration: number, breaks: Interval[]): Interval[] {
  const slots: Interval[] = [];
  let cur = toMinutes(start);
  const stop = toMinutes(end);

  while (cur + duration <= stop) {
    const s = cur;
    const e = cur + duration;
    const overlapsBreak = breaks.some((b) => s < toMinutes(b.end) && e > toMinutes(b.start));
    if (!overlapsBreak) slots.push({ start: toHHmm(s), end: toHHmm(e) });
    cur += duration;
  }
  return slots;
}

// Default slot length in minutes (env DEFAULT_SLOT_DURATION, §3).
export const defaultSlotDuration = () => env.DEFAULT_SLOT_DURATION;

// "09:40" + 20 -> "10:00"; wraps past midnight ("23:50" + 20 -> "00:10").
export function addMinutes(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number);
  const total = (h * 60 + m + minutes) % (24 * 60);
  return toHHmm(total);
}
```

> The engine aligns slot boundaries to the session start (doc §16 does not require clock-aligned slots).

### Step 19.2 — Availability service

```ts
// src/services/availability.service.ts
import { generateSlots } from '../utils/slots';

const DAY_MAP = ['SUNDAY','MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'] as const;

export const availabilityService = {
  async getBookableSlots(doctorId: string, date: string, consultationType: string) {
    const doctor = await prisma.doctor.findUnique({ where: { id: doctorId } });
    if (!doctor || !doctor.isActive) throw Errors.notFound('Doctor');
    if (doctor.verificationStatus !== 'VERIFIED') throw Errors.doctorNotVerified();
    if (!doctor.consultationTypes.includes(consultationType as any)) {
      throw new AppError(422, 'CONSULTATION_TYPE_UNSUPPORTED', 'Doctor does not support this consultation type');
    }

    const day = DAY_MAP[new Date(`${date}T00:00:00Z`).getUTCDay()];

    const [availabilities, leave, blocks, holds, booked] = await Promise.all([
      prisma.doctorAvailability.findMany({ where: { doctorId, dayOfWeek: day as any, isActive: true } }),
      prisma.doctorLeave.findFirst({
        where: { doctorId, status: 'APPROVED', leaveStart: { lte: new Date(`${date}T23:59:59Z`) }, leaveEnd: { gte: new Date(`${date}T00:00:00Z`) } },
      }),
      prisma.doctorBlockedSlot.findMany({ where: { doctorId, blockDate: new Date(date) } }),
      prisma.appointmentHold.findMany({
        where: { doctorId, appointmentDate: new Date(date), status: 'ACTIVE', holdExpiresAt: { gt: new Date() } },
      }),
      prisma.appointment.findMany({
        where: { doctorId, appointmentDate: new Date(date), status: { in: ['PENDING_PAYMENT', 'CONFIRMED'] } },
      }),
    ]);

    if (leave) return []; // doctor on leave -> no slots

    const now = new Date();
    const result = new Set<string>();

    for (const av of availabilities) {
      const breaks = av.breakStart && av.breakEnd
        ? [{ start: av.breakStart, end: av.breakEnd }]
        : [];
      const slots = generateSlots(av.startTime, av.endTime, av.slotDuration, breaks);

      for (const s of slots) {
        // remove blocked
        const blocked = blocks.some((b) => s.start < b.endTime && s.end >= b.startTime);
        if (blocked) continue;

        // remove held / booked
        const taken = [...holds, ...booked].some((x: any) => x.startTime === s.start);
        if (taken) continue;

        // remove expired (past) slots in doctor timezone
        const slotInstant = zonedToUtc(date, s.start, av.timezone);
        if (slotInstant <= now) continue;

        result.add(s.start);
      }
    }

    return [...result].sort();
  },
};
```

### Step 19.3 — Public endpoint

```http
GET /api/v1/doctors/:id/availability?date=2026-10-20&consultationType=IN_PERSON
```

Response:

```json
{ "success": true, "data": { "date": "2026-10-20", "slots": ["09:00","09:20","09:40"] } }
```

**Role logic:** public/patient/doctor all may read availability. No auth required for public read, but rate-limited.

---

## 20. Appointment Engine & Double-Booking Prevention

### Step 20.1 — The atomic booking flow (doc §19, §20, §119)

1. Validate doctor (exists, VERIFIED, active, supports type).
2. Validate date/time (not past, within schedule).
3. Re-check availability.
4. Compute price **server-side** (base fee − coupon).
5. Create `AppointmentHold` with `holdExpiresAt` (e.g. now + 10 min).
6. Create payment order (if payment required).
7. On successful server-side payment verification → **transactionally**:
   - Re-verify slot.
   - Insert `Appointment` (`CONFIRMED`).
   - Mark hold `CONSUMED`.
   - Create `Payment` success record.
   - Create `DoctorEarning`.
   - Enqueue notifications + reminders.

### Step 20.1b — Slot validation checklist (doc §17)

Every one of these must pass before a booking is accepted; any failure rejects with the mapped code:

```text
 1. Doctor exists?                   -> DOCTOR_NOT_FOUND
 2. Doctor is verified?              -> DOCTOR_NOT_VERIFIED
 3. Doctor is active (not suspended/deleted)?  -> DOCTOR_NOT_FOUND / FORBIDDEN
 4. Date valid format?               -> VALIDATION_ERROR
 5. Date not in the past?            -> INVALID_DATE
 6. Slot belongs to doctor schedule? -> SLOT_UNAVAILABLE
 7. Doctor not on leave?             -> SLOT_UNAVAILABLE
 8. Slot not blocked?                -> SLOT_UNAVAILABLE
 9. Slot not already booked/held?    -> SLOT_UNAVAILABLE
10. Slot not expired?                -> SLOT_UNAVAILABLE
11. Consultation type supported?     -> CONSULTATION_TYPE_UNSUPPORTED
12. Patient allowed to book?         -> FORBIDDEN (e.g. account suspended/blacklisted)
```

```ts
// src/utils/slotValidation.ts
export async function validateBookingSlot(dto: {
  patientUserId: string; doctorId: string; appointmentDate: string; startTime: string; consultationType: string;
}) {
  const doctor = await prisma.doctor.findUnique({ where: { id: dto.doctorId } });
  if (!doctor || doctor.deletedAt) throw Errors.notFound('Doctor');                    // 1
  if (doctor.verificationStatus !== 'VERIFIED') throw Errors.doctorNotVerified();      // 2
  if (!doctor.isActive) throw Errors.forbidden();                                      // 3
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dto.appointmentDate)) throw Errors.validation([]);   // 4
  const dayStart = new Date(`${dto.appointmentDate}T00:00:00Z`);
  if (dayStart < new Date(new Date().toDateString())) throw new AppError(422, 'INVALID_DATE', 'Date is in the past'); // 5
  if (!doctor.consultationTypes.includes(dto.consultationType as any))
    throw new AppError(422, 'CONSULTATION_TYPE_UNSUPPORTED', 'Unsupported consultation type'); // 11

  const patient = await prisma.user.findUnique({ where: { id: dto.patientUserId } });
  if (!patient || patient.status === 'SUSPENDED' || patient.status === 'DELETED') throw Errors.forbidden(); // 12

  // 6,7,8,9,10 handled by the Availability Engine (schedule/leave/block/hold/booked/expired)
  const slots = await availabilityService.getBookableSlots(dto.doctorId, dto.appointmentDate, dto.consultationType);
  if (!slots.includes(dto.startTime)) throw Errors.slotUnavailable();

  return doctor;
}
```

### Step 20.2 — Appointment service (create + hold)

```ts
// src/services/appointment.service.ts
export const appointmentService = {
  async createBooking(patientId: string, dto: CreateAppointmentDto) {
    const doctor = await prisma.doctor.findUnique({ where: { id: dto.doctorId } });
    if (!doctor || !doctor.isActive) throw Errors.notFound('Doctor');
    if (doctor.verificationStatus !== 'VERIFIED') throw Errors.doctorNotVerified();
    if (!doctor.consultationTypes.includes(dto.consultationType as any)) {
      throw new AppError(422, 'CONSULTATION_TYPE_UNSUPPORTED', 'Unsupported consultation type');
    }

    // date not in past
    if (new Date(`${dto.appointmentDate}T00:00:00Z`) < new Date(new Date().toDateString())) {
      throw new AppError(422, 'INVALID_DATE', 'Date is in the past');
    }

    // server-side price
    const fee = doctor.consultationFee;
    let discount = 0;
    let couponId: string | null = null;
    if (dto.couponCode) {
      const c = await couponService.evaluate(dto.couponCode, patientId, doctor, fee);
      discount = c.discount; couponId = c.couponId;
    }
    const payable = Math.max(0, fee - discount);

    // verify slot is truly free (uses same availability engine)
    const slots = await availabilityService.getBookableSlots(doctor.id, dto.appointmentDate, dto.consultationType);
    if (!slots.includes(dto.startTime)) throw Errors.slotUnavailable();

    // create hold + payment order (transaction)
    return prisma.$transaction(async (tx) => {
      const hold = await tx.appointmentHold.create({
        data: {
          doctorId: doctor.id, patientId,
          appointmentDate: new Date(dto.appointmentDate),
          startTime: dto.startTime, endTime: addMinutes(dto.startTime, defaultSlotDuration()),
          consultationType: dto.consultationType,
          status: 'ACTIVE',
          holdExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
        },
      });

      const payment = await tx.payment.create({
        data: {
          patientId, doctorId: doctor.id, gateway: env.PAYMENT_GATEWAY,
          orderId: `ord_${hold.id}`, amount: payable, status: 'CREATED',
        },
      });

      return { holdId: hold.id, paymentId: payment.id, orderId: payment.orderId, payable, currency: doctor.currency };
    });
  },
};
```

### Step 20.3 — Atomic confirmation (the critical transaction)

```ts
async confirmAppointment(orderId: string, gatewayTxnId: string, gatewayPayload: unknown) {
  try {
    return await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({ where: { orderId } });
      if (!payment) throw Errors.notFound('Payment');
      if (payment.status === 'SUCCESS') return payment;      // idempotent
      if (payment.status !== 'CREATED' && payment.status !== 'PENDING') throw Errors.paymentFailed();

      const hold = await tx.appointmentHold.findFirst({
        where: { id: payment.orderId.replace('ord_', ''), status: 'ACTIVE', holdExpiresAt: { gt: new Date() } },
      });

      // Insert appointment — partial unique index enforces no double booking.
      const appointment = await tx.appointment.create({
        data: {
          patientId: payment.patientId,
          doctorId: payment.doctorId!,
          appointmentDate: hold?.appointmentDate ?? new Date(),
          startTime: hold?.startTime ?? '00:00',
          endTime: hold?.endTime ?? '00:00',
          consultationType: hold?.consultationType ?? 'IN_PERSON',
          status: 'CONFIRMED',
          fee: payment.amount,
          payableAmount: payment.amount,
          currency: payment.currency,
        },
      });

      await tx.payment.update({
        where: { orderId },
        data: { status: 'SUCCESS', transactionId: gatewayTxnId, appointmentId: appointment.id, paidAt: new Date(), gatewayPayload: gatewayPayload as any },
      });

      if (hold) await tx.appointmentHold.update({ where: { id: hold.id }, data: { status: 'CONSUMED' } });

      // doctor earning (stored, not recalculated later — doc §32)
      const commissionPct = await getSetting('platform_commission_pct', 10);
      const platformFee = Math.round((payment.amount * commissionPct) / 100);
      await tx.doctorEarning.create({
        data: {
          doctorId: payment.doctorId!, paymentId: payment.id, appointmentId: appointment.id,
          grossAmount: payment.amount, platformFee, doctorAmount: payment.amount - platformFee,
          currency: payment.currency, payoutStatus: 'PENDING',
        },
      });

      // enqueue notifications + reminders outside critical section (see §31)
      return appointment;
    });
  } catch (e: any) {
    // PostgreSQL unique violation => slot taken by a concurrent request
    if (e?.code === 'P2002' || e?.code === '23505') throw Errors.slotUnavailable();
    throw e;
  }
}
```

**Double-booking guarantee:** The partial unique index `uniq_active_booking` (§10.2) is the final authority. Even if two requests pass availability checks simultaneously, only one `INSERT` succeeds; the other raises a unique violation mapped to `SLOT_UNAVAILABLE`.

### Step 20.4 — Hold cleanup worker (doc §25)

```ts
// src/jobs/holdCleanup.job.ts
export async function cleanExpiredHolds() {
  await prisma.appointmentHold.updateMany({
    where: { status: 'ACTIVE', holdExpiresAt: { lt: new Date() } },
    data: { status: 'EXPIRED' },
  });
  await prisma.appointment.updateMany({
    where: { status: 'PENDING_PAYMENT', createdAt: { lt: new Date(Date.now() - 15 * 60 * 1000) } },
    data: { status: 'EXPIRED' },
  });
}
```

### Step 20.5 — Appointment APIs & routes

```ts
// src/routes/appointment.routes.ts
appointmentRoutes.post('/', authenticate, requireRole('PATIENT'), validate(createAppointmentSchema), appointmentController.create);
appointmentRoutes.get('/', authenticate, requireRole('PATIENT','DOCTOR'), appointmentController.listMine);
appointmentRoutes.get('/:id', authenticate, requireRole('PATIENT','DOCTOR'), requireAppointmentAccess, appointmentController.getOne);
appointmentRoutes.post('/:id/cancel', authenticate, requireRole('PATIENT','DOCTOR'), requireAppointmentAccess, appointmentController.cancel);
appointmentRoutes.post('/:id/reschedule', authenticate, requireRole('PATIENT'), requireAppointmentAccess, appointmentController.reschedule);
appointmentRoutes.post('/:id/complete', authenticate, requireRole('DOCTOR'), requireAppointmentAccess, appointmentController.complete);
appointmentRoutes.post('/:id/no-show', authenticate, requireRole('DOCTOR'), requireAppointmentAccess, appointmentController.noShow);
```

### Step 20.6 — State machine guard (doc §21, §92)

```ts
// src/utils/stateMachine.ts
const ALLOWED: Record<string, string[]> = {
  PENDING_PAYMENT: ['CONFIRMED', 'EXPIRED'],
  CONFIRMED: ['RESCHEDULED', 'CANCELLED_BY_PATIENT', 'CANCELLED_BY_DOCTOR', 'COMPLETED', 'NO_SHOW'],
  RESCHEDULED: ['CONFIRMED'],
};

export function assertTransition(from: string, to: string) {
  if (!ALLOWED[from]?.includes(to)) throw Errors.invalidTransition();
}
```

Call `assertTransition(appointment.status, 'COMPLETED')` etc. before any status change.

---

## 21. Payment Module & Webhooks

### Step 21.1 — Endpoints (doc §67)

```http
POST /api/v1/payments/create-order   (PATIENT)
POST /api/v1/payments/verify         (PATIENT)
POST /api/v1/payments/webhook        (public, signature-verified)
GET  /api/v1/payments/:id            (owner / admin)
POST /api/v1/payments/:id/refund     (admin: payments.refund)
```

### Step 21.2 — Gateway signature helpers (`src/utils/gatewaySignature.ts`)

Provider-specific: replace the signed payload with your gateway's documented signing string.

```ts
import crypto from 'crypto';
import { env } from '../config/env';

const hmac = (payload: string) =>
  crypto.createHmac('sha256', env.PAYMENT_WEBHOOK_SECRET ?? '').update(payload).digest('hex');

// Constant-time compare — signatures must never be compared with ===.
const safeEqual = (a: string, b: string) => {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};

// Checkout-time signature over orderId + transaction id.
export function signatureMatches(input: { orderId: string; txnId: string; signature: string }) {
  return safeEqual(hmac(`${input.orderId}.${input.txnId}`), input.signature);
}

// Webhook signature over the exact raw request body.
// Mount the webhook route with express.raw() (or capture rawBody) —
// re-serializing parsed JSON changes the bytes and breaks the signature.
export function verifyWebhookSignature(rawBody: string, headerSignature?: string) {
  if (!headerSignature || !env.PAYMENT_WEBHOOK_SECRET) return false;
  return safeEqual(hmac(rawBody), headerSignature);
}
```

### Step 21.3 — Server verification (never trust client amount)

```ts
// src/services/payment.service.ts
async verify(paymentId: string, gatewaySignature: string, gatewayTxnId: string) {
  const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!payment) throw Errors.notFound('Payment');

  // Verify gateway signature server-side using secret (provider-specific).
  const valid = signatureMatches({ orderId: payment.orderId, txnId: gatewayTxnId, signature: gatewaySignature });
  if (!valid) throw Errors.paymentFailed();

  return appointmentService.confirmAppointment(payment.orderId, gatewayTxnId, { verified: true });
}
```

### Step 21.4 — Webhook handler (idempotent, doc §94)

```ts
// src/controllers/payment.controller.ts (excerpt)
export const handleWebhook: RequestHandler = async (req, res, next) => {
  try {
    // 1. verify signature over the raw request body (helpers in Step 21.2)
    const rawBody = req.rawBody ?? '';
    if (!verifyWebhookSignature(rawBody, String(req.headers['x-gateway-signature'] ?? ''))) {
      return res.status(400).json({ success: false, code: 'INVALID_SIGNATURE' });
    }

    const eventId = req.body.event_id ?? req.body.id;
    const eventType = req.body.event;

    // 2. idempotency
    const seen = await prisma.paymentWebhookEvent.findUnique({ where: { eventId } });
    if (seen) return res.json({ success: true, deduplicated: true });

    // 3. process transactionally
    await prisma.$transaction(async (tx) => {
      await tx.paymentWebhookEvent.create({
        data: { gateway: env.PAYMENT_GATEWAY, eventId, eventType, payload: req.body },
      });
      if (eventType === 'payment.captured' || eventType === 'payment.succeeded') {
        await appointmentService.confirmAppointment(req.body.order_id, req.body.transaction_id, req.body);
      } else if (eventType === 'payment.failed') {
        await prisma.payment.updateMany({ where: { orderId: req.body.order_id }, data: { status: 'FAILED' } });
      }
    });

    res.json({ success: true });
  } catch (e) { next(e); }
};
```

**Payment security (doc §34):** amount computed on server; raw card data never stored; webhook idempotent; state changes logged.

---

## 22. Refund Module

### Step 22.1 — Refund calculation utility

```ts
// src/utils/refund.ts
export function calculateRefund(policy: { hours24: number; hours12: number }, amount: number, hoursToAppt: number) {
  if (hoursToAppt >= 24) return Math.round((amount * policy.hours24) / 100);
  if (hoursToAppt >= 12) return Math.round((amount * policy.hours12) / 100);
  return 0;
}
```

### Step 22.2 — Refund service (idempotent)

```ts
// src/services/refund.service.ts
async createRefund(paymentId: string, appointmentId: string, amount: number, reason: string) {
  const idempotencyKey = `refund_${paymentId}_${amount}`;

  return prisma.$transaction(async (tx) => {
    // prevent duplicate refunds (doc §35)
    const existing = await tx.refund.findUnique({ where: { idempotencyKey } });
    if (existing) return existing;

    const refund = await tx.refund.create({
      data: { paymentId, appointmentId, amount, reason, status: 'PENDING', idempotencyKey },
    });
    await tx.payment.update({ where: { id: paymentId }, data: { status: 'REFUND_PENDING' } });
    // enqueue refund job -> gateway
    return refund;
  });
}
```

On gateway confirmation: set refund `SUCCESS`, payment `REFUNDED`/`PARTIALLY_REFUNDED`, append audit log, notify patient.

---

## 23. Cancellation & Rescheduling

### Step 23.1 — Cancellation flow (doc §27, §28)

```ts
async cancel(actor: { userId: string; role: string; profileId?: string }, appointmentId: string, reason: string) {
  const appt = await prisma.appointment.findUnique({ where: { id: appointmentId }, include: { payment: true } });
  if (!appt) throw Errors.notFound('Appointment');

  assertTransition(appt.status, actor.role === 'DOCTOR' ? 'CANCELLED_BY_DOCTOR' : 'CANCELLED_BY_PATIENT');

  // policy: deadline + refund percentage
  const hoursToAppt = (apptInstant(appt) - Date.now()) / 36e5;
  const cancelWindowHrs = await getSetting('cancellation_window_hours', 12);
  if (actor.role === 'PATIENT' && hoursToAppt < 0) throw new AppError(409, 'CANCELLATION_NOT_ALLOWED', 'Appointment already started');

  return prisma.$transaction(async (tx) => {
    const updated = await tx.appointment.update({
      where: { id: appointmentId },
      data: {
        status: actor.role === 'DOCTOR' ? 'CANCELLED_BY_DOCTOR' : 'CANCELLED_BY_PATIENT',
        cancellationReason: reason, cancelledBy: actor.userId, cancelledAt: new Date(),
      },
    });

    if (appt.payment?.status === 'SUCCESS') {
      const refundAmount = calculateRefund(await getRefundPolicy(), appt.payment.amount, hoursToAppt);
      if (refundAmount > 0) {
        await refundService.createRefund(appt.payment.id, appointmentId, refundAmount, reason);
      }
    }

    // slot is implicitly released: partial unique index excludes cancelled statuses
    return updated;
  });
}
```

### Step 23.2 — Rescheduling flow (doc §29) — reserve new BEFORE releasing old

```ts
async reschedule(patientId: string, appointmentId: string, newDate: string, newStart: string) {
  const appt = await prisma.appointment.findUnique({ where: { id: appointmentId } });
  if (!appt) throw Errors.notFound('Appointment');
  if (appt.patientId !== patientId) throw Errors.forbidden();
  assertTransition(appt.status, 'RESCHEDULED');

  const slots = await availabilityService.getBookableSlots(appt.doctorId, newDate, appt.consultationType);
  if (!slots.includes(newStart)) throw Errors.slotUnavailable();

  return prisma.$transaction(async (tx) => {
    // 1. Create the NEW appointment first (unique index protects the new slot).
    const created = await tx.appointment.create({
      data: {
        patientId, doctorId: appt.doctorId, appointmentDate: new Date(newDate),
        startTime: newStart, endTime: addMinutes(newStart, defaultSlotDuration()),
        consultationType: appt.consultationType, status: 'CONFIRMED',
        fee: appt.fee, payableAmount: appt.payableAmount, currency: appt.currency,
        rescheduledFromId: appt.id,
      },
    });

    // 2. Only after the new slot is secured, mark the old appointment rescheduled.
    //    (Marking it RESCHEDULED removes it from the partial unique index, freeing the old slot.)
    await tx.appointment.update({ where: { id: appt.id }, data: { status: 'RESCHEDULED' } });

    // 3. Notify both parties; adjust payment/refund if policy requires.
    return created;
  });
}
```

**Why this order matters:** if the new slot reservation fails, the old appointment remains `CONFIRMED` and the patient loses nothing (doc §29).

---

## 24. Consultation, Completion & No-Show

### Step 24.1 — Video session (doc §87, §88)

```http
POST /api/v1/appointments/:id/session   (DOCTOR)  — create meeting, store meetingUrl
GET  /api/v1/appointments/:id/join      (PATIENT/DOCTOR) — validate access window
```

Join window check:

```ts
const start = apptInstant(appt);
const joinFrom = new Date(start.getTime() - 10 * 60 * 1000);
const joinUntil = new Date(start.getTime() + 30 * 60 * 1000);
if (Date.now() < joinFrom.getTime() || Date.now() > joinUntil.getTime()) {
  throw new AppError(403, 'JOIN_WINDOW_CLOSED', 'Join window is not active');
}
```

### Step 24.2 — Completion (doc §30)

```http
POST /api/v1/appointments/:id/complete   (DOCTOR)
```

On completion (transaction):
- `appointment.status = COMPLETED`, `completedAt = now`.
- Update doctor `ratingCount`/`ratingAvg` eligibility (review now allowed).
- Earnings already stored at payment time; mark payable.
- Create medical record (if enabled).
- Notify patient.

### Step 24.3 — No-show (doc §31)

```http
POST /api/v1/appointments/:id/no-show   (DOCTOR)
```

Allowed only after `appointment end + grace period`. Sets `NO_SHOW`; tracked for reporting. No refund unless policy says otherwise.

---

## 25. Prescription Module

### Step 25.1 — Endpoints

```http
POST  /api/v1/prescriptions          (DOCTOR) — create for own COMPLETED/ongoing appointment
GET   /api/v1/prescriptions          (PATIENT own / DOCTOR created)
GET   /api/v1/prescriptions/:id      (owner doctor, owning patient)
PATCH /api/v1/prescriptions/:id      (DOCTOR, before publish)
POST  /api/v1/prescriptions/:id/publish (DOCTOR) — notify patient
```

**Role logic:**
- Doctor can only create for appointments where `appointment.doctorId === profileId`.
- Patient can only read their own (`patientId === profileId`).
- Admin has **no** direct prescription access without explicit permission + audit.

### Step 25.2 — Create logic

```ts
async create(doctorId: string, dto: { appointmentId: string; diagnosis?: string; instructions?: string; followUpDate?: string; items: MedicineDto[] }) {
  const appt = await prisma.appointment.findUnique({ where: { id: dto.appointmentId } });
  if (!appt || appt.doctorId !== doctorId) throw Errors.forbidden();
  if (!['CONFIRMED', 'COMPLETED'].includes(appt.status)) throw Errors.invalidTransition();

  return prisma.$transaction(async (tx) => {
    const prescription = await tx.prescription.create({
      data: {
        appointmentId: dto.appointmentId, doctorId, patientId: appt.patientId,
        diagnosis: dto.diagnosis, instructions: dto.instructions,
        followUpDate: dto.followUpDate ? new Date(dto.followUpDate) : null,
        items: { create: dto.items },
      },
      include: { items: true },
    });
    return prescription;
  });
}
```

---

## 26. Medical Records Module

```http
GET  /api/v1/medical-records          (PATIENT own / DOCTOR care-related)
POST /api/v1/medical-records          (PATIENT upload permitted docs)
```

**Access policy (doc §37, §76):**
- Patient → own records only (`patientId === profileId`).
- Doctor → records tied to an appointment where the doctor is involved (authorized care relationship).
- Admin → limited operational access; every sensitive access writes an `audit_logs` row.

```ts
async listForActor(actor: { role: string; profileId?: string; userId: string }) {
  if (actor.role === 'PATIENT') {
    return prisma.medicalRecord.findMany({ where: { patientId: actor.profileId } });
  }
  if (actor.role === 'DOCTOR') {
    return prisma.medicalRecord.findMany({
      where: { OR: [{ doctorId: actor.profileId }, { appointment: { doctorId: actor.profileId } }] },
    });
  }
  throw Errors.forbidden(); // admins use a separate, audited endpoint
}
```

---

## 27. Reviews Module

### Step 27.1 — Eligibility (doc §38)

```ts
async create(patientId: string, dto: { appointmentId: string; rating: number; comment?: string }) {
  const appt = await prisma.appointment.findUnique({
    where: { id: dto.appointmentId }, include: { review: true },
  });
  if (!appt) throw Errors.notFound('Appointment');
  if (appt.patientId !== patientId) throw Errors.forbidden();
  if (appt.status !== 'COMPLETED') throw new AppError(400, 'REVIEW_NOT_ELIGIBLE', 'Only completed appointments can be reviewed');
  if (appt.review) throw new AppError(409, 'REVIEW_EXISTS', 'A review already exists for this appointment');

  return prisma.$transaction(async (tx) => {
    const review = await tx.review.create({
      data: { appointmentId: dto.appointmentId, patientId, doctorId: appt.doctorId, rating: dto.rating, comment: dto.comment },
    });
    // recompute doctor rating aggregates
    const agg = await tx.review.aggregate({
      where: { doctorId: appt.doctorId, status: 'VISIBLE' }, _avg: { rating: true }, _count: true,
    });
    await tx.doctor.update({
      where: { id: appt.doctorId },
      data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count },
    });
    return review;
  });
}
```

### Step 27.2 — Moderation

```http
GET  /api/v1/admin/reviews                     (reviews.read)
POST /api/v1/admin/reviews/:id/moderate        (reviews.moderate) — VISIBLE|HIDDEN|REMOVED
POST /api/v1/reviews/:id/report                (PATIENT)
```

Every moderation writes an audit log.

---

## 28. Complaints Module

```http
POST  /api/v1/complaints               (PATIENT) — OPEN
GET   /api/v1/complaints               (PATIENT own)
GET   /api/v1/admin/complaints         (complaints.read)
PATCH /api/v1/admin/complaints/:id     (complaints.manage) — assign / status / resolution
```

Status flow: `OPEN → IN_PROGRESS → RESOLVED | REJECTED`. Assignment sets `assignedAdmin`. Every change audited.

---

## 29. Coupons Module

### Step 29.1 — Atomic evaluation (doc §54)

```ts
// src/services/coupon.service.ts
async evaluate(code: string, userId: string, doctor: any, orderAmount: number) {
  const coupon = await prisma.coupon.findUnique({ where: { code } });
  if (!coupon || !coupon.isActive || coupon.deletedAt) throw new AppError(400, 'COUPON_INVALID', 'Invalid coupon');

  const now = new Date();
  if (now < coupon.startAt || now >= coupon.expiresAt) throw new AppError(400, 'COUPON_EXPIRED', 'Coupon expired');
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) throw new AppError(400, 'COUPON_EXHAUSTED', 'Coupon usage limit reached');
  if (orderAmount < coupon.minimumOrder) throw new AppError(400, 'COUPON_MIN_ORDER', 'Order below minimum');

  const userUses = await prisma.couponRedemption.count({ where: { couponId: coupon.id, userId } });
  if (userUses >= coupon.perUserLimit) throw new AppError(400, 'COUPON_USER_LIMIT', 'Per-user limit reached');

  if (coupon.specializationId) {
    const matches = await prisma.doctorSpecialization.count({
      where: { doctorId: doctor.id, specializationId: coupon.specializationId },
    });
    if (!matches) throw new AppError(400, 'COUPON_NOT_APPLICABLE', 'Coupon not applicable to this doctor');
  }

  let discount = coupon.discountType === 'FLAT'
    ? coupon.discountValue
    : Math.round((orderAmount * coupon.discountValue) / 100);
  if (coupon.maximumDiscount) discount = Math.min(discount, coupon.maximumDiscount);

  return { couponId: coupon.id, discount };
}
```

### Step 29.2 — Redeem atomically at confirmation

Inside the appointment-confirmation transaction, increment `usedCount` with a conditional update and insert `CouponRedemption` (unique on `couponId + appointmentId`), preventing double redemption.

---

## 30. Doctor Earnings & Payouts

- Earnings are **created at payment confirmation** and **stored** (never recalculated from current settings — doc §32).
- `platformFee = round(amount × commission_pct / 100)`; `doctorAmount = amount − platformFee − tax`.

```http
GET  /api/v1/doctors/me/earnings        (DOCTOR)
GET  /api/v1/doctors/me/transactions    (DOCTOR)
GET  /api/v1/admin/payouts              (payments.read)
POST /api/v1/admin/payouts/:doctorId/run (payments.refund or dedicated payout permission)
```

Payout status lifecycle: `PENDING → PROCESSING → PAID` (or `FAILED` / `ON_HOLD`).

Aggregate endpoint:

```ts
async getEarnings(doctorId: string) {
  const [agg, recent] = await Promise.all([
    prisma.doctorEarning.aggregate({
      where: { doctorId, payoutStatus: { in: ['PENDING', 'PROCESSING'] } },
      _sum: { doctorAmount: true, platformFee: true, grossAmount: true },
    }),
    prisma.doctorEarning.findMany({ where: { doctorId }, orderBy: { createdAt: 'desc' }, take: 20 }),
  ]);
  return { payable: agg._sum.doctorAmount ?? 0, recent };
}
```

---

## 31. Notifications & Background Jobs

### Step 31.1 — Notification events (doc §40)

```text
ACCOUNT_CREATED, DOCTOR_VERIFIED, APPOINTMENT_CREATED, APPOINTMENT_CONFIRMED,
APPOINTMENT_RESCHEDULED, APPOINTMENT_CANCELLED, PAYMENT_SUCCESS, PAYMENT_FAILED,
REFUND_SUCCESS, APPOINTMENT_REMINDER, PRESCRIPTION_CREATED, COMPLAINT_UPDATED
```

### Step 31.2 — Notification service (in-app record + delivery rows)

```ts
// src/services/notification.service.ts
export async function notify(userId: string, type: string, title: string, message: string, data?: object, channels = ['IN_APP']) {
  const notification = await prisma.notification.create({
    data: { userId, type, title, message, data: data as any },
  });
  await prisma.notificationDelivery.createMany({
    data: channels.map((channel) => ({ notificationId: notification.id, channel: channel as any })),
  });
  // enqueue per-channel jobs
  for (const channel of channels) {
    if (channel !== 'IN_APP') {
      await notificationQueue.add('deliver', { notificationId: notification.id, channel });
    }
  }
  return notification;
}
```

**Privacy (doc §109):** push/SMS payloads must NOT contain medical details — only generic text + deep link.

### Step 31.3 — BullMQ queues (`src/jobs/queues.ts`)

```ts
import { Queue } from 'bullmq';
import { connection } from '../config/redis';

export const notificationQueue = new Queue('notification', { connection });
export const reminderQueue     = new Queue('appointment-reminder', { connection });
export const refundQueue       = new Queue('refund', { connection });
export const holdCleanupQueue  = new Queue('expired-hold-cleanup', { connection });
export const reportQueue       = new Queue('report-generation', { connection });
```

### Step 31.4 — Reminder scheduling (doc §41)

On appointment confirmation, schedule delayed jobs at `-24h`, `-1h`, `-15m` with the appointment id. Each processor re-validates:

```ts
// src/jobs/reminder.processor.ts
export async function processReminder(job) {
  const appt = await prisma.appointment.findUnique({ where: { id: job.data.appointmentId } });
  if (!appt) return;                              // already deleted
  if (appt.status !== 'CONFIRMED') return;        // cancelled/rescheduled
  // check "reminder already sent" via notification type + appointment id
  const already = await prisma.notification.findFirst({
    where: { userId: job.data.userId, type: `APPOINTMENT_REMINDER:${job.data.offset}`, data: { path: ['appointmentId'], equals: appt.id } },
  });
  if (already) return;                             // idempotent
  await notify(job.data.userId, `APPOINTMENT_REMINDER:${job.data.offset}`, 'Appointment reminder', 'You have an upcoming appointment');
}
```

### Step 31.5 — Idempotency across jobs

All job processors must be safe to retry: use unique keys (`gateway_event_id`, notification type + appointment id, refund idempotency key). Configure BullMQ `attempts` + exponential backoff.

---

## 32. Admin Dashboard & Management APIs

### Step 32.1 — Dashboard metrics (doc §46, §91)

```http
GET /api/v1/admin/dashboard?range=today|yesterday|7d|30d|month|custom&from=&to=
```

```ts
async getDashboard(range: { from: Date; to: Date }) {
  const [patients, doctors, verified, pending, todayAppts, completed, cancelled, revenue, refunds, openComplaints] =
    await Promise.all([
      prisma.patient.count({ where: { deletedAt: null } }),
      prisma.doctor.count({ where: { deletedAt: null } }),
      prisma.doctor.count({ where: { verificationStatus: 'VERIFIED' } }),
      prisma.doctor.count({ where: { verificationStatus: 'PENDING' } }),
      prisma.appointment.count({ where: { appointmentDate: new Date(new Date().toDateString()) } }),
      prisma.appointment.count({ where: { status: 'COMPLETED', createdAt: { gte: range.from, lte: range.to } } }),
      prisma.appointment.count({ where: { status: { in: ['CANCELLED_BY_PATIENT','CANCELLED_BY_DOCTOR'] }, createdAt: { gte: range.from, lte: range.to } } }),
      prisma.payment.aggregate({ where: { status: 'SUCCESS', createdAt: { gte: range.from, lte: range.to } }, _sum: { amount: true } }),
      prisma.refund.aggregate({ where: { status: 'SUCCESS', requestedAt: { gte: range.from, lte: range.to } }, _sum: { amount: true } }),
      prisma.complaint.count({ where: { status: 'OPEN' } }),
    ]);

  const platformCommission = await prisma.doctorEarning.aggregate({
    where: { createdAt: { gte: range.from, lte: range.to } }, _sum: { platformFee: true },
  });

  return {
    patients, doctors, verified, pending, todayAppts, completed, cancelled,
    revenue: revenue._sum.amount ?? 0,
    platformCommission: platformCommission._sum.platformFee ?? 0,
    refunds: refunds._sum.amount ?? 0,
    openComplaints,
  };
}
```

Every admin route: `authenticate` + `requirePermission(...)`. Every mutating action writes an `audit_logs` row.

### Step 32.2 — Admin route map

```ts
// src/routes/admin.routes.ts
adminRoutes.use(authenticate);

adminRoutes.get('/dashboard', requirePermission('dashboard.read'), dashboardController.get);

adminRoutes.get('/users', requirePermission('users.read'), userAdminController.list);
adminRoutes.patch('/users/:id/suspend', requirePermission('users.suspend'), userAdminController.suspend);

adminRoutes.get('/doctors/pending', requirePermission('doctors.read'), doctorAdminController.pending);
adminRoutes.post('/doctors/:id/approve', requirePermission('doctors.verify'), doctorAdminController.approve);
adminRoutes.post('/doctors/:id/reject', requirePermission('doctors.reject'), doctorAdminController.reject);
adminRoutes.post('/doctors/:id/suspend', requirePermission('doctors.suspend'), doctorAdminController.suspend);

adminRoutes.get('/appointments', requirePermission('appointments.read'), appointmentAdminController.list);
adminRoutes.post('/appointments/:id/cancel', requirePermission('appointments.cancel'), appointmentAdminController.cancel);
adminRoutes.post('/appointments/:id/reschedule', requirePermission('appointments.reschedule'), appointmentAdminController.reschedule);

adminRoutes.get('/payments', requirePermission('payments.read'), paymentAdminController.list);
adminRoutes.get('/refunds', requirePermission('payments.read'), refundAdminController.list);

adminRoutes.get('/reviews', requirePermission('reviews.read'), reviewAdminController.list);
adminRoutes.post('/reviews/:id/moderate', requirePermission('reviews.moderate'), reviewAdminController.moderate);

adminRoutes.get('/complaints', requirePermission('complaints.read'), complaintAdminController.list);
adminRoutes.patch('/complaints/:id', requirePermission('complaints.manage'), complaintAdminController.update);

adminRoutes.get('/audit-logs', requirePermission('audit_logs.read'), auditController.list);
```

### Step 32.3 — Suspension flow (doc §47)

```ts
async suspendUser(adminId: string, userId: string, reason: string) {
  return prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { status: 'SUSPENDED' } });
    // invalidate all active sessions
    await tx.refreshSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.auditLog.create({
      data: { actorId: adminId, action: 'USER_SUSPENDED', resource: `user_${userId}`, resourceId: userId, newValue: { reason } },
    });
  });
}
```

---

## 33. Reports & Audit Logs

### Step 33.1 — Reports (doc §82, §83)

```http
GET /api/v1/admin/reports/appointments?from=&to=&groupBy=day|month
GET /api/v1/admin/reports/revenue?from=&to=
GET /api/v1/admin/reports/doctors
POST /api/v1/admin/reports/export        (reports.export) -> background job -> signed URL
```

- All report queries use a clearly defined timezone (default `Asia/Kolkata` via setting).
- Large exports run as BullMQ `report-generation` jobs and notify the admin when ready.
- Sortable fields are whitelisted.

### Step 33.2 — Audit helper (doc §57)

```ts
// src/utils/audit.ts
export async function audit(actorId: string | null, actorRole: string | null, action: string, resource: string, resourceId: string | null, oldValue?: object, newValue?: object, ip?: string, userAgent?: string) {
  await prisma.auditLog.create({
    data: { actorId, actorRole: actorRole as any, action, resource, resourceId, oldValue: oldValue as any, newValue: newValue as any, ip, userAgent },
  });
}
```

Audit logs are append-only — never update/delete them from application code.

---

## 34. CMS & System Settings

### Step 34.1 — CMS

```http
GET   /api/v1/cms/:slug               (public, PUBLISHED only)
GET   /api/v1/admin/cms               (cms.read)
POST  /api/v1/admin/cms               (cms.write)
PATCH /api/v1/admin/cms/:id           (cms.write)
POST  /api/v1/admin/cms/:id/publish   (cms.write)
```

Status: `DRAFT → PUBLISHED → ARCHIVED`.

### Step 34.2 — Settings

```http
GET   /api/v1/admin/settings          (settings.read)
PATCH /api/v1/admin/settings          (settings.write)
```

Critical settings (`platform_commission_pct`, `refund_policy`, `cancellation_window_hours`, `leave_policy`, `maintenance_mode`) require: auth + permission + validation + audit log (doc §56).

```ts
// src/services/settings.service.ts
const cache = new Map<string, unknown>();

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  if (cache.has(key)) return cache.get(key) as T;
  const row = await prisma.systemSetting.findUnique({ where: { key } });
  const value = (row?.value as T) ?? fallback;
  cache.set(key, value);
  return value;
}

export async function setSetting(key: string, value: unknown, adminId: string) {
  const existing = await prisma.systemSetting.findUnique({ where: { key } });
  await prisma.$transaction(async (tx) => {
    await tx.systemSetting.upsert({
      where: { key }, update: { value: value as any, updatedBy: adminId },
      create: { key, value: value as any, updatedBy: adminId },
    });
    await tx.auditLog.create({
      data: { actorId: adminId, action: 'SETTING_UPDATED', resource: `setting_${key}`, oldValue: existing?.value as any, newValue: value as any },
    });
  });
  cache.delete(key);
}
```

---

## 35. File Upload Module

### Step 35.1 — Multer + MIME/size validation (doc §74)

```ts
// src/middleware/upload.ts
import multer from 'multer';
const storage = multer.memoryStorage();

export const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'application/pdf'];
    if (!allowed.includes(file.mimetype)) return cb(new Error('Unsupported file type'));
    cb(null, true);
  },
});
```

### Step 35.2 — Private storage + signed URLs

- Store private medical/verification files under non-public keys; keep only `fileKey` in the DB.
- Serve via short-lived signed URLs (`GET /api/v1/files/:id/signed-url`) that verify ownership/permission first.
- Never store a permanent public URL for medical records.

---

## 36. Security Hardening

```ts
// src/middleware/rateLimit.ts
import rateLimit from 'express-rate-limit';

export const authRateLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false });
export const searchRateLimiter = rateLimit({ windowMs: 60 * 1000, max: 120 });
export const adminRateLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30 });
```

Checklist (doc §75, §110, §111):

- [ ] HTTPS terminated at Nginx / load balancer.
- [ ] Helmet security headers.
- [ ] CORS allowlist (no wildcard with credentials).
- [ ] argon2 password hashing (never bcrypt plaintext / MD5).
- [ ] JWT secrets from secret manager, not code.
- [ ] Access token short-lived; refresh rotated and revocable.
- [ ] Resource-ownership checks on every patient/doctor resource (`requireAppointmentAccess` pattern).
- [ ] Admin endpoints: auth + permission + resource validation + audit.
- [ ] Rate limiting on auth, OTP, password reset, payments, uploads, admin login.
- [ ] Request body size limits.
- [ ] Zod validation on all inputs.
- [ ] No stack traces / secrets in production responses.
- [ ] Structured logs exclude passwords, tokens, secrets, medical documents.
- [ ] Redis used only for queues/cache of non-sensitive data (never medical records, payment status responses).

---

## 37. Docker, Deployment & Health Checks

### Step 37.1 — Production compose (doc §101)

```yaml
services:
  backend:       { build: ./backend, env_file: .env, depends_on: [postgres, redis] }
  worker:        { build: ./backend, command: npm run worker, env_file: .env, depends_on: [postgres, redis] }
  postgres:      { image: postgres:15, volumes: [pgdata:/var/lib/postgresql/data] }
  redis:         { image: redis:7 }
  nginx:         { image: nginx:alpine, ports: ["443:443"], depends_on: [backend] }
volumes: { pgdata: {} }
```

### Step 37.2 — Health endpoints (doc §104)

```ts
app.get('/health', (_req, res) => res.json({ status: 'ok' }));
app.get('/health/live', (_req, res) => res.json({ status: 'alive' }));
app.get('/health/ready', async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ status: 'ready', db: true });
});
```

### Step 37.3 — CI/CD (doc §102)

Pipeline: install → lint → test → build → docker build → push → deploy → health check.
Run migrations in deploy step: `npx prisma migrate deploy`.

### Step 37.4 — Backups (doc §107)

- Daily/weekly/monthly `pg_dump`, encrypted, access-controlled, restore-tested.
- Also back up uploaded documents and audit logs.

---

## 38. Integration Order & Test Checklist

### Step 38.1 — Build order (doc §122)

```text
1.  Project setup (Express + TS + Prisma + Postgres + Redis)
2.  Migrations: enums, users, profiles, admin RBAC, audit, settings
3.  Authentication (register/login/refresh/logout/reset)
4.  RBAC middleware (requireRole + requirePermission + ownership)
5.  Profiles (patient/doctor)
6.  Specializations + seed
7.  Doctor registration + documents
8.  Doctor verification (approve/reject/suspend)
9.  Schedule (availability/leaves/blocked)
10. Availability engine (slot generation)
11. Appointment hold + create booking
12. Atomic confirmation + partial unique index (double-booking)
13. Payment order + verify + idempotent webhook
14. Refund + cancellation policy
15. Reschedule (reserve-then-release)
16. Notifications + BullMQ jobs + reminders
17. Consultation + completion + no-show
18. Prescriptions
19. Medical records
20. Reviews
21. Complaints
22. Doctor earnings + payouts
23. Admin dashboard + management endpoints
24. Reports + audit logs
25. CMS + settings
26. File uploads + signed URLs
27. Security hardening + rate limits
28. Tests, Docker, CI/CD, monitoring, backups
```

### Step 38.2 — Critical integration tests (doc §99)

```text
BOOKING
[ ] Valid slot books successfully
[ ] Already-booked slot returns 409 SLOT_UNAVAILABLE
[ ] Two concurrent bookings -> exactly one succeeds (partial unique index)
[ ] Leave prevents booking
[ ] Blocked slot prevents booking
[ ] Past date rejected
[ ] Inactive/unverified doctor cannot be booked
[ ] Payment failure leaves appointment unconfirmed + releases hold

CANCELLATION
[ ] Valid cancellation succeeds; slot freed
[ ] Invalid state transition rejected
[ ] Refund amount matches policy
[ ] Duplicate refund prevented (idempotency key)
[ ] Notifications dispatched

RESCHEDULE
[ ] New slot reserved before old released
[ ] Failure to reserve new slot keeps old appointment CONFIRMED
[ ] Old slot freed only after successful reschedule

AUTHORIZATION
[ ] Patient A cannot read Patient B data (403)
[ ] Doctor cannot read unrelated patient records
[ ] Patient cannot access admin endpoints
[ ] Suspended user cannot log in
[ ] Expired/invalid access token rejected
[ ] Invalid webhook signature rejected
[ ] Admin actions always write audit_logs
```

### Step 38.3 — Definition of Done (doc §121)

Only ship when: auth + verification + RBAC work; availability is correct; booking is transaction-safe and double-booking-proof; payments verified server-side; webhooks idempotent; refund/reschedule policies correct; medical data access controlled and audited; reminders reliable; reports accurate; security controls enabled; backups and restore tested.

---

## 39. Doctor Search Module

> Covers source doc §8 (Doctor Search Logic) and §64 (Doctor APIs).

### Step 39.1 — Endpoint & filters

```http
GET /api/v1/doctors?search=&specialization=&location=&gender=&language=
                    &minExperience=&maxFee=&minRating=&consultationType=
                    &date=&availableOnly=&sort=&page=&limit=
```

All query params validated by `searchDoctorsSchema` (whitelisted names only).

### Step 39.2 — Query builder (`src/services/search.service.ts`)

```ts
type DoctorSearchInput = {
  search?: string; specialization?: string; location?: string; gender?: string;
  language?: string; minExperience?: number; maxFee?: number; minRating?: number;
  consultationType?: ConsultationType; date?: string; availableOnly?: boolean;
  sort?: string; page: number; limit: number;
};

export const searchService = {
  async searchDoctors(f: DoctorSearchInput) {
    const where: Prisma.DoctorWhereInput = {
      deletedAt: null,
      isActive: true,
      verificationStatus: 'VERIFIED',              // only verified doctors are searchable
    };

    if (f.minExperience) where.experienceYears = { gte: f.minExperience };
    if (f.maxFee) where.consultationFee = { lte: f.maxFee };
    if (f.minRating) where.ratingAvg = { gte: f.minRating };
    if (f.language) where.languages = { has: f.language };
    if (f.consultationType) where.consultationTypes = { has: f.consultationType };
    if (f.location) {
      where.OR = [
        { clinicAddress: { contains: f.location, mode: 'insensitive' } },
        { clinicName: { contains: f.location, mode: 'insensitive' } },
      ];
    }
    if (f.search) {
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : []),
        { OR: [
          { fullName: { contains: f.search, mode: 'insensitive' } },
          { bio: { contains: f.search, mode: 'insensitive' } },
          { clinicName: { contains: f.search, mode: 'insensitive' } },
        ] },
      ];
    }
    if (f.specialization) {
      where.specializations = { some: { specialization: { slug: f.specialization } } };
    }

    const orderBy = sortMap(f.sort); // whitelist -> { field: 'asc'|'desc' }

    const [data, total] = await prisma.$transaction([
      prisma.doctor.findMany({
        where, orderBy,
        skip: (f.page - 1) * f.limit, take: f.limit,
        select: {
          id: true, fullName: true, profilePhoto: true, qualification: true,
          experienceYears: true, consultationFee: true, currency: true,
          ratingAvg: true, ratingCount: true, languages: true,
          clinicName: true, clinicAddress: true, consultationTypes: true,
          specializations: { select: { specialization: { select: { name: true, slug: true } } } },
        },
      }),
      prisma.doctor.count({ where }),
    ]);

    // "availableOnly" filters post-query using the Availability Engine (doc §8)
    if (f.availableOnly && f.date) {
      const filtered = [] as typeof data;
      for (const d of data) {
        const slots = await availabilityService.getBookableSlots(d.id, f.date, f.consultationType ?? 'IN_PERSON');
        if (slots.length) filtered.push(d);
      }
      return { data: filtered, total: filtered.length };
    }

    return { data, total };
  },
};

function sortMap(sort?: string) {
  // whitelist to avoid unsafe query construction (doc §81)
  const allowed: Record<string, Prisma.DoctorOrderByWithRelationInput> = {
    fee_asc: { consultationFee: 'asc' }, fee_desc: { consultationFee: 'desc' },
    rating_desc: { ratingAvg: 'desc' }, experience_desc: { experienceYears: 'desc' },
    newest: { createdAt: 'desc' },
  };
  return sort && allowed[sort] ? allowed[sort] : { ratingAvg: 'desc' };
}
```

### Step 39.3 — Role logic

- **Public / PATIENT / DOCTOR / ADMIN:** may search. Search is rate-limited (`searchRateLimiter`).
- Only `VERIFIED` + `isActive` + not soft-deleted doctors appear.
- Response is cached (see §42) and paginated (§40).

---

## 40. Pagination, Sorting & Filtering

> Covers source doc §80, §81.

### Step 40.1 — Standard paginated response

```ts
export function paginate<T>(res: Response, data: T[], total: number, page: number, limit: number) {
  return res.json({
    success: true,
    data,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}
```

Response shape matches doc §80.

### Step 40.2 — Reusable helpers

```ts
// src/utils/query.ts
export const skipTake = (page: number, limit: number) => ({ skip: (page - 1) * limit, take: limit });

export function buildOrderBy<T>(sort: string | undefined, whitelist: Record<string, T>, fallback: T): T {
  if (!sort) return fallback;
  const dir = sort.startsWith('-') ? 'desc' : 'asc';
  const field = sort.replace(/^-/, '');
  const mapped = whitelist[field];
  if (!mapped) return fallback;
  return { [field]: dir } as T;
}
```

**Rules:** every list endpoint accepts `page` + `limit` (1–100); sorting is always whitelisted; filtering uses validated fields only. Never interpolate raw `sort` into SQL.

---

## 41. Timezone Handling

> Covers source doc §18 (Timezone Logic).

### Step 41.1 — Storage & display rules

- **Database:** all datetimes stored as UTC (`timestamptz` / Prisma `DateTime`).
- **Schedules:** stored as wall-clock `HH:mm` + `timezone` per availability row.
- **Appointments:** retain `timezone` so reminders and joins compute correctly.
- Never rely on the server's local timezone.

### Step 41.2 — Conversion helpers (`src/utils/timezone.ts`)

```ts
// Convert a wall-clock date + time in a specific IANA timezone to a UTC Date.
export function zonedToUtc(date: string, time: string, timezone: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  // Build a UTC guess then correct by the zone offset at that instant.
  const guess = new Date(Date.UTC(y, m - 1, d, hh, mm));
  const offset = getZoneOffsetMs(guess, timezone);
  return new Date(guess.getTime() - offset);
}

function getZoneOffsetMs(instant: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone, hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const parts = Object.fromEntries(dtf.formatToParts(instant).map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return asUtc - instant.getTime();
}

export const apptInstant = (a: { appointmentDate: Date; startTime: string; timezone: string }) =>
  zonedToUtc(a.appointmentDate.toISOString().slice(0, 10), a.startTime, a.timezone);
```

### Step 41.3 — Usage

- Availability Engine uses `zonedToUtc` to drop expired slots.
- Cancellation refund tiers use `apptInstant(...)` vs `Date.now()`.
- Reminder jobs schedule against the appointment's UTC instant.
- Reports/date filters use the configured platform timezone (`getSetting('timezone', 'Asia/Kolkata')`).

---

## 42. Caching Strategy

> Covers source doc §78.

### Step 42.1 — Safe-to-cache vs never-cache

| Cache | Never cache |
|---|---|
| Specializations list | Private medical records |
| Public doctor search results | Sensitive appointment data |
| CMS published content | Payment status |
| System settings (non-secret) | Permission-sensitive responses |

### Step 42.2 — Redis cache helper (`src/utils/cache.ts`)

```ts
import { redis } from '../config/redis';

export async function cacheGet<T>(key: string): Promise<T | null> {
  const raw = await redis.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

export async function cacheSet(key: string, value: unknown, ttlSeconds = 300) {
  await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
}

export async function cacheDel(...keys: string[]) {
  if (keys.length) await redis.del(...keys);
}
```

### Step 42.3 — Invalidation

- Specializations: invalidate `specs:list` on create/update/deactivate.
- CMS: invalidate `cms:{slug}` on publish/update.
- Settings: the in-memory `getSetting` cache is cleared in `setSetting`; also `cacheDel('settings:*')`.
- Search: short TTL (60s) keyed on normalized filter hash; never cache per-user private data.

```ts
// src/services/catalog.service.ts
export async function listSpecializations() {
  const cached = await cacheGet<any[]>('specs:list');
  if (cached) return cached;
  const data = await prisma.specialization.findMany({ where: { isActive: true, deletedAt: null }, orderBy: { sortOrder: 'asc' } });
  await cacheSet('specs:list', data, 600);
  return data;
}
```

---

## 43. Search Performance

> Covers source doc §79.

### Step 43.1 — Start simple: PostgreSQL

For small/medium scale, use Postgres indexes + full-text search. Add a raw migration:

```sql
-- Trigram index for fuzzy doctor name / clinic search
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS idx_doctors_name_trgm ON doctors USING gin (full_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_doctors_clinic_trgm ON doctors USING gin (clinic_name gin_trgm_ops);

-- Full-text search vector
ALTER TABLE doctors ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (to_tsvector('english', coalesce(full_name,'') || ' ' || coalesce(bio,''))) STORED;
CREATE INDEX IF NOT EXISTS idx_doctors_fts ON doctors USING gin (search_vector);
```

Query:

```ts
const rows = await prisma.$queryRaw`
  SELECT id FROM doctors
  WHERE search_vector @@ websearch_to_tsquery('english', ${term})
     OR full_name % ${term}
  ORDER BY similarity(full_name, ${term}) DESC
  LIMIT 20`;
```

### Step 43.2 — Scale up later

- Move to **OpenSearch/Elasticsearch** only when Postgres FTS no longer meets latency targets (doc §79).
- Keep Postgres as the source of truth and index asynchronously via a BullMQ `search-index` job.
- Never introduce a search cluster before the simplest solution fails measured requirements.

---

## 44. Soft Delete Strategy

> Covers source doc §96.

### Step 44.1 — Rule

Prefer soft deletion (`deleted_at`) for business-critical records: `users`, `doctors`, `patients`, `specializations`, `cms_content`, `coupons`. Never silently destroy financial or audit history.

### Step 44.2 — Scopes

```ts
// Active records only (default in repositories)
prisma.doctor.findMany({ where: { deletedAt: null } });

// Soft delete
prisma.doctor.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } });
```

### Step 44.3 — Application rules

- All list/detail queries filter `deletedAt: null` unless the actor is admin with restore permission.
- Deleting a **user** cascades soft-delete to their profile and revokes all refresh sessions.
- **Never soft-delete** `payments`, `refunds`, `doctor_earnings`, `audit_logs` — these are append-only financial/audit records.
- Admin "restore" sets `deletedAt = null` + writes an audit log.

---

## 45. Maintenance Mode

> Covers source doc §95.

### Step 45.1 — Setting

Stored in `system_settings` under key `maintenance_mode` (`true`/`false`), toggled by admin (`settings.write`) with audit logging.

### Step 45.2 — Middleware

```ts
// src/middleware/maintenance.ts
import { getSetting } from '../services/settings.service';
import { AppError } from '../utils/errors';

export const maintenanceGuard: RequestHandler = async (req, _res, next) => {
  try {
    const on = await getSetting('maintenance_mode', false);
    if (!on) return next();

    // Admin routes remain accessible; public/existing session writes are restricted.
    if (req.path.startsWith('/admin') || req.auth?.role === 'ADMIN' || req.auth?.role === 'SUPER_ADMIN') {
      return next();
    }
    if (req.method !== 'GET') {
      throw new AppError(503, 'MAINTENANCE_MODE', 'Platform is under maintenance. Please try again later.');
    }
    next();
  } catch (e) { next(e); }
};
```

### Step 45.3 — Behavior

- Public GET pages remain readable (show notice via a `GET /api/v1/status` flag).
- New bookings / payments / uploads blocked during maintenance.
- Admin panel and health checks remain up.

---

## 46. Data Retention & Privacy Compliance

> Covers source doc §97 and §109.

### Step 46.1 — Retention policy (configurable)

```ts
const RETENTION_DAYS: Record<string, number | null> = {
  appointments: 2555,      // 7 years (financial/medical)
  payments: 2555,
  refunds: 2555,
  medical_records: null,   // keep until patient-requested deletion per jurisdiction
  doctor_documents: 2555,
  audit_logs: 3650,
  notifications: 180,
  password_reset_tokens: 1,
  email_verification_tokens: 1,
  refresh_sessions: 30,
};
```

### Step 46.2 — Cleanup jobs

```ts
// src/jobs/retention.job.ts (scheduled daily)
const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

export async function purgeExpired() {
  const now = new Date();
  await prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: now } } });
  await prisma.emailVerificationToken.deleteMany({ where: { expiresAt: { lt: now } } });
  await prisma.refreshSession.deleteMany({ where: { expiresAt: { lt: now } } });
  await prisma.notification.deleteMany({
    where: { createdAt: { lt: daysAgo(RETENTION_DAYS.notifications!) } },
  });
}
```

### Step 46.3 — Healthcare-data rules (doc §109)

- Least-privilege access; admin does **not** automatically get medical-data access.
- Audit every access to sensitive records.
- No medical details in push/SMS payloads.
- Review applicable healthcare/privacy regulations for the deployment jurisdiction before launch.

---

## 47. Doctor & Patient Dashboard Data APIs

> Covers source doc §89 (Doctor Dashboard Data) and §90 (Patient Dashboard Data).

### Step 47.1 — Doctor dashboard

```http
GET /api/v1/doctors/me/dashboard        (DOCTOR)
```

```ts
async getDoctorDashboard(doctorId: string) {
  const today = new Date(new Date().toDateString());
  const [todays, upcoming, completed, cancelled, uniquePatients, revenue, recentReviews] =
    await Promise.all([
      prisma.appointment.count({ where: { doctorId, appointmentDate: today, status: { in: ['CONFIRMED','PENDING_PAYMENT'] } } }),
      prisma.appointment.count({ where: { doctorId, status: 'CONFIRMED', appointmentDate: { gte: today } } }),
      prisma.appointment.count({ where: { doctorId, status: 'COMPLETED' } }),
      prisma.appointment.count({ where: { doctorId, status: { in: ['CANCELLED_BY_PATIENT','CANCELLED_BY_DOCTOR'] } } }),
      prisma.appointment.findMany({ where: { doctorId }, distinct: ['patientId'], select: { patientId: true } }),
      prisma.doctorEarning.aggregate({ where: { doctorId }, _sum: { doctorAmount: true } }),
      prisma.review.findMany({ where: { doctorId, status: 'VISIBLE' }, orderBy: { createdAt: 'desc' }, take: 5 }),
    ]);

  return {
    cards: { todays: todays, upcoming, completed, cancelled, patients: uniquePatients.length, revenue: revenue._sum.doctorAmount ?? 0 },
    recentReviews,
    // tables: today's schedule + upcoming (fetched via /appointments endpoint)
  };
}
```

Also expose `GET /api/v1/doctors/me/dashboard/charts?range=` for appointments/revenue/patient-count over time.

### Step 47.2 — Patient dashboard

```http
GET /api/v1/patients/me/dashboard        (PATIENT)
```

```ts
async getPatientDashboard(patientId: string) {
  const now = new Date();
  const [upcoming, completed, prescriptions, unread] = await Promise.all([
    prisma.appointment.findFirst({ where: { patientId, status: 'CONFIRMED', appointmentDate: { gte: now } }, orderBy: { appointmentDate: 'asc' } }),
    prisma.appointment.count({ where: { patientId, status: 'COMPLETED' } }),
    prisma.prescription.count({ where: { patientId } }),
    prisma.notification.count({ where: { userId: (await prisma.patient.findUnique({ where: { id: patientId } }))!.userId, readAt: null } }),
  ]);
  return { cards: { upcoming, completed, prescriptions, unread } };
}
```

Recommended-doctors and recent-records sections reuse §39 search and §26 records endpoints scoped to the patient.

---

## 48. Admin User Management (Full)

> Covers source doc §47.

```http
GET    /api/v1/admin/users?role=&status=&search=&page=&limit=   (users.read)
GET    /api/v1/admin/users/:id                                  (users.read)
PATCH  /api/v1/admin/users/:id                                  (users.write)  — permitted fields only
POST   /api/v1/admin/users/:id/activate                         (users.write)
POST   /api/v1/admin/users/:id/deactivate                       (users.write)
POST   /api/v1/admin/users/:id/suspend                          (users.suspend)
POST   /api/v1/admin/users/:id/restore                          (users.write)
```

```ts
async suspend(adminId: string, userId: string, reason: string) {
  return prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { status: 'SUSPENDED' } });
    await tx.refreshSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.auditLog.create({
      data: { actorId: adminId, action: 'USER_SUSPENDED', resource: `user_${userId}`, resourceId: userId, newValue: { reason } },
    });
  });
}

async activate(adminId: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { status: 'ACTIVE' } });
    await tx.auditLog.create({ data: { actorId: adminId, action: 'USER_ACTIVATED', resource: `user_${userId}`, resourceId: userId } });
  });
}
```

**Rules (doc §47):** sensitive user information cannot be changed without the appropriate permission; suspension invalidates active sessions and always writes an audit log; every action is permission-gated.

---

## 49. Consolidated API Structure

> Covers source doc §62, §63–§70.

```text
/api/v1/auth
  POST   /register/patient      POST /register/doctor
  POST   /login                 POST /logout        POST /refresh
  POST   /forgot-password       POST /reset-password

/api/v1/users
  GET    /me                    PATCH /me

/api/v1/patients
  GET    /me                    PATCH /me           GET /me/dashboard

/api/v1/doctors                       (public)
  GET    /                      GET /:id            GET /:id/availability
  GET    /:id/reviews
/api/v1/doctors/me                    (DOCTOR)
  GET    /                        PATCH /            POST /documents      POST /submit
  GET    /dashboard
  GET    /availability          POST /availability  PATCH/DELETE /availability/:id
  POST   /leaves                GET  /leaves        DELETE /leaves/:id
  POST   /blocked-slots         GET  /blocked-slots DELETE /blocked-slots/:id
  GET    /earnings              GET  /transactions

/api/v1/specializations               (public GET)
  GET    /                      GET /:id

/api/v1/availability
  GET    /doctors/:id           (alias of doctor availability)

/api/v1/appointments
  POST   /                      GET /                GET /:id
  POST   /:id/cancel            POST /:id/reschedule POST /:id/complete
  POST   /:id/no-show           POST /:id/session    GET  /:id/join

/api/v1/payments
  POST   /create-order          POST /verify          POST /webhook
  GET    /:id                   POST /:id/refund

/api/v1/refunds
  GET    /                      GET /:id

/api/v1/prescriptions
  POST   /                      GET /                GET /:id
  PATCH  /:id                   POST /:id/publish

/api/v1/medical-records
  GET    /                      POST /               GET /:id

/api/v1/reviews
  POST   /                      PATCH /:id           DELETE /:id
  POST   /:id/report

/api/v1/complaints
  POST   /                      GET /                GET /:id

/api/v1/notifications
  GET    /                      PATCH /:id/read      PATCH /read-all

/api/v1/coupons
  POST   /validate              (admin create/update under /admin)

/api/v1/admin                          (ADMIN + permission)
  GET    /dashboard
  GET    /users                 PATCH /users/:id     POST /users/:id/[activate|deactivate|suspend|restore]
  GET    /doctors               GET /doctors/pending
  POST   /doctors/:id/[approve|reject|suspend]
  GET    /specializations       POST /specializations  PATCH/DELETE /specializations/:id
  GET    /appointments          POST /appointments/:id/[cancel|reschedule]
  GET    /payments              GET /refunds          POST /refunds/:id/retry
  GET    /reviews               POST /reviews/:id/moderate
  GET    /complaints            PATCH /complaints/:id
  GET    /coupons               POST /coupons         PATCH/DELETE /coupons/:id
  GET    /reports               POST /reports/export
  GET    /cms                   POST /cms             PATCH /cms/:id   POST /cms/:id/publish
  GET    /settings              PATCH /settings
  GET    /admin-users           POST /admin-users     PATCH /admin-users/:id
  GET    /audit-logs

/api/v1/reports                            (reports.read)
/api/v1/settings                           (public read of safe settings)
/health  /health/live  /health/ready       (no auth)
```

---

## 50. Performance Requirements & Optimization

> Covers source doc §100.

### Step 50.1 — What to monitor/measure

```text
API p50 / p95 / p99
Database query latency
Queue latency
Search latency
Booking transaction latency
Payment verification latency
```

### Step 50.2 — Optimization toolkit

```text
Indexes              -> §10.3 + §43
Pagination           -> §40
Caching              -> §42
Connection pooling   -> PgBouncer / Prisma pool settings
Background jobs      -> §31 (exports, reminders, reports)
Query optimization   -> avoid N+1, use select + include deliberately
CDN                  -> static assets / CMS media
Code splitting       -> frontend concern
```

### Step 50.3 — Booking path budget

Keep the atomic confirmation transaction (§20.3) short: only the insert + payment update + earning insert inside it. Push notifications, emails, reminders, and search indexing to BullMQ jobs after commit.

Prisma pool config:

```text
DATABASE_URL="...?connection_limit=10&pool_timeout=20"
```

---

## 51. Monitoring, Logging & Observability

> Covers source doc §105 (Monitoring) and §106 (Logging).

### Step 51.1 — Structured logging (`src/config/logger.ts`)

```ts
import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  redact: {
    paths: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.passwordHash', '*.token'],
    censor: '[REDACTED]',
  },
});
```

Log fields (doc §106): `timestamp, request_id, method, path, status, duration, user_id, error_code`.

**Never log** passwords, tokens, payment secrets, or full medical documents.

### Step 51.2 — Request logging middleware

```ts
// src/middleware/requestLogger.ts
import { pinoHttp } from 'pino-http';
import { logger } from '../config/logger';

export const requestLogger = pinoHttp({
  logger,
  customProps: (req) => ({ request_id: (req as any).id, user_id: (req as any).auth?.userId }),
});
```

### Step 51.3 — Monitoring targets & tools (doc §105)

```text
CPU, RAM, Disk
Database health, Redis health
API latency, Error rate, HTTP 5xx
Queue failures, Payment failures, Booking failures, Uptime
```

Tools: Sentry (errors), Prometheus + Grafana (metrics), CloudWatch (cloud), UptimeRobot (uptime). Add `/metrics` (Prometheus) behind network restriction.

---

## 52. Backup, Disaster Recovery & RPO/RTO

> Covers source doc §107 (Backup) and §108 (Disaster Recovery).

### Step 52.1 — Backup strategy

```text
PostgreSQL: daily + weekly + monthly pg_dump; also enable WAL archiving for PITR
Uploaded documents: S3 versioning + lifecycle
Critical configuration + audit logs: backed up
```

All backups: encrypted, access-controlled, versioned, and **restore-tested**.

```bash
pg_dump "$DATABASE_URL" --format=custom --file="backup_$(date +%F).dump"
```

### Step 52.2 — Disaster recovery runbook (doc §108)

```text
1. Database restore (latest full + WAL replay to RPO)
2. Application redeployment (Docker image from registry)
3. Storage restore (S3 bucket/versioning)
4. DNS recovery (Cloudflare failover)
5. Secret recovery (secret manager)
6. Rollback (previous image tag)
```

### Step 52.3 — Define RPO / RTO

Choose based on business needs (do **not** copy blindly):

```text
RPO (max acceptable data loss): e.g. 15 minutes (WAL archiving)
RTO (max acceptable downtime):  e.g. 1 hour
```

Validate by performing a full restore drill into a staging database.

---

## 53. Clinic / Multiple Locations (Phase 2)

> Covers source doc §85 (optional beyond MVP).

If doctors work across multiple clinics, extend the schema:

```prisma
model Clinic {
  id        String   @id @default(uuid()) @db.Uuid
  name      String
  address   String?
  city      String?
  timezone  String   @default("Asia/Kolkata")
  isActive  Boolean  @default(true)
  createdAt DateTime @default(now()) @map("created_at")

  doctors   DoctorClinic[]
  schedules ClinicSchedule[]
  appointments Appointment[]

  @@map("clinics")
}

model DoctorClinic {
  id       String @id @default(uuid()) @db.Uuid
  doctorId String @map("doctor_id") @db.Uuid
  clinicId String @map("clinic_id") @db.Uuid

  @@unique([doctorId, clinicId])
  @@map("doctor_clinics")
}

model ClinicSchedule {
  id           String    @id @default(uuid()) @db.Uuid
  clinicId     String    @map("clinic_id") @db.Uuid
  doctorId     String    @map("doctor_id") @db.Uuid
  dayOfWeek    DayOfWeek @map("day_of_week")
  startTime    String    @map("start_time")
  endTime      String    @map("end_time")
  slotDuration Int       @default(20) @map("slot_duration")

  @@index([doctorId, clinicId, dayOfWeek])
  @@map("clinic_schedules")
}
```

Add `clinicId` to `appointments`. Availability then depends on `doctor + clinic + date + schedule`. Update the partial unique index to include `clinic_id`:

```sql
CREATE UNIQUE INDEX uniq_active_booking
ON appointments (doctor_id, clinic_id, appointment_date, start_time)
WHERE status IN ('PENDING_PAYMENT','CONFIRMED');
```

---

## 54. Group Practice / Organizations (Phase 3)

> Covers source doc §86 (optional for MVP).

```prisma
model Organization {
  id        String   @id @default(uuid()) @db.Uuid
  name      String
  createdAt DateTime @default(now()) @map("created_at")

  clinics   Clinic[]
  @@map("organizations")
}

model Department {
  id             String @id @default(uuid()) @db.Uuid
  clinicId       String @map("clinic_id") @db.Uuid
  name           String
  @@map("departments")
}
```

Hierarchy: `Organization → Clinic → Department → Doctor`. Add nullable `organizationId` / `departmentId` foreign keys where needed. Introduce this only when scale justifies the extra joins and RBAC complexity.

---

## 55. Delivery Scoping: MVP, Phase 2, Phase 3

> Covers source doc §114, §115, §116.

### MVP (build first)

```text
PATIENT: registration, login, doctor search, doctor profile, availability,
         booking, payment, cancellation, notifications
DOCTOR : login, profile, verification, availability, appointments, consultation, earnings
ADMIN  : dashboard, patients, doctors, doctor verification, appointments,
         payments, refunds, reviews, reports
```

### Phase 2

```text
Prescriptions, Medical Records, Advanced Notifications, Coupons,
Advanced Analytics, Video Consultation, Doctor Payouts, Multiple Clinics, Advanced Search
```

### Phase 3

```text
Organizations, Hospital/Clinic Management, Multi-location Doctors,
Advanced Reporting, Advanced RBAC, dedicated Search Engine,
Advanced Fraud Detection, AI features (if clinically & legally appropriate)
```

Microservices only if justified by scale; otherwise keep the modular monolith.

---

## 56. Production Readiness Checklist

> Covers source doc §118.

```text
[ ] Authentication + password reset complete
[ ] RBAC (role + permission) complete and tested
[ ] Doctor verification complete
[ ] Schedule management + slot generation tested
[ ] Double booking prevention tested (concurrent booking)
[ ] Appointment state machine tested
[ ] Cancellation + refund policy tested
[ ] Rescheduling tested (reserve-then-release)
[ ] Payment server verification tested
[ ] Webhooks idempotent + signature-verified
[ ] Notifications + reminder jobs tested
[ ] Prescription + medical-record access tested
[ ] Reviews + complaints tested
[ ] Admin permissions tested; admin actions audited
[ ] Audit logs enabled and reviewed
[ ] File uploads secured (MIME/size/private storage/signed URLs)
[ ] Rate limiting enabled on sensitive endpoints
[ ] HTTPS enabled; security headers + CORS allowlist set
[ ] Database indexes reviewed (§10.3, §43)
[ ] Pagination + sort whitelisting enforced
[ ] Database backups configured + restore tested
[ ] Monitoring + alerts configured (§51)
[ ] Health checks configured (§37.2)
[ ] CI/CD configured and repeatable (§37.3)
[ ] Production secrets in secret manager
[ ] E2E booking flow passed
[ ] Security review completed
[ ] Privacy/healthcare legal review completed
[ ] Disaster recovery (RPO/RTO) tested
```

---

## Appendix A — Role → Permission Quick Reference

| Module | Patient | Doctor | Admin permission |
|---|---|---|---|
| Auth | register/login/reset | login/reset | admin login |
| Profile | own | own | `users.read/write` |
| Search | read | read | read |
| Schedule | — | manage own | — |
| Availability | read | read own | read |
| Booking | create/cancel/reschedule | — | `appointments.manage` |
| Consultation | join | start/complete/no-show | — |
| Payment | pay/request refund | view earnings | `payments.read/refund` |
| Prescription | read own | create | (restricted) |
| Medical records | own | care-related | audited only |
| Reviews | create own | view/reply | `reviews.read/moderate` |
| Complaints | create/list own | — | `complaints.read/manage` |
| Coupons | apply | — | `coupons.read/write` |
| Reports | — | own earnings | `reports.read/export` |
| CMS/Settings | read published | read | `cms.*` / `settings.*` |
| Audit logs | — | — | `audit_logs.read` |
| Admin management | — | — | SUPER_ADMIN only |

## Appendix B — Error Code Reference

```text
INVALID_CREDENTIALS       ACCOUNT_SUSPENDED        DOCTOR_NOT_FOUND
DOCTOR_NOT_VERIFIED       SLOT_UNAVAILABLE         INVALID_STATUS_TRANSITION
APPOINTMENT_NOT_FOUND     PAYMENT_FAILED           REFUND_FAILED
COUPON_INVALID            COUPON_EXPIRED           COUPON_EXHAUSTED
CONSULTATION_TYPE_UNSUPPORTED                      INVALID_DATE
LEAVE_CONFLICT            JOIN_WINDOW_CLOSED        FORBIDDEN
VALIDATION_ERROR          CONFLICT                 NOT_FOUND
INTERNAL_ERROR
```

## Appendix C — Database Tables (final list)

```text
users                       patients                  doctors
doctor_documents            specializations           doctor_specializations
doctor_availability         doctor_leaves             doctor_blocked_slots
appointments                appointment_holds         payments
payment_webhook_events      refunds                   doctor_earnings
prescriptions               prescription_items        medical_records
reviews                     complaints                notifications
notification_deliveries     coupons                   coupon_redemptions
admin_users                 admin_roles               admin_permissions
role_permissions            audit_logs                system_settings
cms_content                 refresh_sessions          password_reset_tokens
email_verification_tokens

-- Optional (Phase 2 / Phase 3 — see §53, §54)
clinics                     doctor_clinics            clinic_schedules
organizations               departments
```

**Coverage note:** This guide maps every backend-relevant section of the source blueprint (doc §1–§125). Frontend-only sections (doc §43, §44 app pages; §111 frontend security) are out of backend scope and intentionally referenced rather than implemented here.

---

**End of Backend Integration Guide** — derived from the master blueprint (`doctor-appointment-system-complete-documentation.md`). PostgreSQL is the mandated datastore; all role-based logic is enforced through JWT identity + `requireRole` / `requirePermission` / ownership middleware.
