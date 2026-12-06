# Doctor Appointment & Booking System
## Complete Functional, Technical, Business Logic and Admin Panel Documentation

> **Purpose:** This document is the master implementation blueprint for a production-oriented doctor appointment platform. It covers patient, doctor, admin, appointment, scheduling, payment, notification, prescription, medical-record, security, reporting, testing, deployment, and operational logic.

---

# 1. System Overview

The system consists of three primary applications/roles:

```text
                         Doctor Appointment System
                                  |
             +--------------------+--------------------+
             |                    |                    |
          PATIENT               DOCTOR               ADMIN
             |                    |                    |
       Find Doctors         Manage Schedule      Manage Platform
       Book Slots           Manage Patients      Verify Doctors
       Pay                   Consult Patients     Manage Payments
       Cancel/Reschedule     Prescriptions        Reports/Analytics
       Reviews               Earnings             Settings/CMS
```

## 1.1 Main Goals

- Allow patients to find suitable doctors.
- Show real-time or reliably calculated availability.
- Prevent double booking.
- Support appointment booking, cancellation and rescheduling.
- Support online and in-person consultations.
- Allow doctors to manage working hours, breaks and leave.
- Allow admins to verify and manage doctors.
- Handle payments and refunds securely.
- Send appointment reminders and transactional notifications.
- Provide prescriptions and medical records where required.
- Provide a complete administrative control system.
- Maintain audit trails and strong authorization.
- Support production deployment, monitoring and backups.

---

# 2. Roles and Permissions

## 2.1 Patient

Patient permissions:

```text
AUTH
  register
  login
  logout
  verify account
  reset password

PROFILE
  view own profile
  edit own profile

DOCTORS
  search doctors
  filter doctors
  view doctor profile
  view availability

APPOINTMENTS
  create appointment
  view own appointments
  cancel own appointment
  reschedule own appointment
  join eligible consultation
  view appointment history

PAYMENTS
  initiate payment
  view own payments
  view receipts
  request eligible refund

HEALTHCARE
  view own prescriptions
  view own medical records
  upload permitted documents

REVIEWS
  create eligible review
  edit own review according to policy
  report review/content

NOTIFICATIONS
  view own notifications
  mark notification as read

COMPLAINTS
  create complaint
  view own complaints
```

## 2.2 Doctor

Doctor permissions:

```text
AUTH
  register
  login
  logout
  reset password

PROFILE
  manage professional profile
  upload verification documents
  manage clinic information

SCHEDULE
  configure weekly schedule
  configure breaks
  configure slot duration
  add leave
  block slots
  manage exceptions

APPOINTMENTS
  view assigned appointments
  confirm where applicable
  cancel according to policy
  reschedule according to policy
  start consultation
  complete consultation
  mark no-show where authorized

PATIENTS
  view permitted patient information
  view relevant medical history
  add consultation notes

HEALTHCARE
  create prescription
  view previous permitted records

FINANCE
  view earnings
  view transactions/payout status

REVIEWS
  view reviews
  respond where supported

NOTIFICATIONS
  view notifications
```

## 2.3 Admin

Admin permissions should be permission-based rather than relying only on one `ADMIN` role.

Example permissions:

```text
dashboard.read

users.read
users.write
users.suspend

doctors.read
doctors.verify
doctors.reject
doctors.suspend

specializations.read
specializations.write

appointments.read
appointments.manage
appointments.cancel
appointments.reschedule

payments.read
payments.refund

reviews.read
reviews.moderate

complaints.read
complaints.manage

coupons.read
coupons.write

reports.read
reports.export

cms.read
cms.write

settings.read
settings.write

admins.read
admins.write

audit_logs.read
```

## 2.4 Super Admin

Super Admin can additionally:

- Manage admin accounts.
- Manage admin permissions.
- Change critical system settings.
- Manage payment configuration.
- Manage platform commission.
- Access sensitive audit logs.
- Perform emergency account actions.

---

# 3. Core Modules

```text
1. Authentication
2. User Management
3. Patient Management
4. Doctor Management
5. Specialization Management
6. Doctor Verification
7. Schedule Management
8. Availability Engine
9. Appointment Engine
10. Payment
11. Refund
12. Notifications
13. Consultation
14. Prescription
15. Medical Records
16. Reviews
17. Complaints
18. Coupons
19. Doctor Earnings
20. Admin Dashboard
21. Reports
22. CMS
23. System Settings
24. Audit Logs
25. Security
26. Testing
27. Deployment
28. Monitoring
29. Backup and Recovery
```

---

# 4. Recommended Technology Stack

## Frontend

```text
React
TypeScript
Vite
React Router
Redux Toolkit
RTK Query or TanStack Query
React Hook Form
Zod
Axios
Tailwind CSS or Material UI
```

## Backend

```text
Node.js
Express.js
TypeScript
REST API
JWT
bcrypt/argon2
Multer
```

## Database

Recommended:

```text
PostgreSQL
Prisma
```

Alternative:

```text
MongoDB
Mongoose
```

## Supporting Services

```text
Redis
BullMQ
AWS S3 / Cloudinary
Firebase Cloud Messaging
Email provider
SMS provider
Razorpay / Stripe
Sentry
Prometheus/Grafana or cloud monitoring
```

---

# 5. High-Level Architecture

```text
                    INTERNET
                       |
                   Cloudflare
                       |
                Load Balancer/Nginx
                       |
          +------------+------------+
          |                         |
      Web Apps                  Admin App
          |                         |
          +------------+------------+
                       |
                  REST API
                       |
                Node.js / Express
                       |
        +--------------+--------------+
        |              |              |
     Services       Workers        Repositories
        |              |              |
        +--------------+--------------+
                       |
              +--------+--------+
              |                 |
          PostgreSQL          Redis
              |                 |
          Persistent        Queues/Cache
            Data
              |
        Object Storage
              |
        S3 / Cloudinary

External integrations:
Payment Gateway
Email
SMS
Push Notifications
Video Consultation Provider
```

---

# 6. Authentication Logic

## 6.1 Registration

Patient:

```text
Enter name
Enter email/phone
Enter password
Validate input
Check duplicate account
Hash password
Create user
Create patient profile
Send verification
Return appropriate response
```

Doctor:

```text
Enter account details
Enter professional details
Upload required documents
Validate files
Create doctor account
Set verification_status = PENDING
Notify admin
```

## 6.2 Login

```text
Login request
      |
Validate input
      |
Find user
      |
Check account status
      |
Verify password
      |
Create access token
      |
Create refresh token
      |
Return authenticated session
```

Account statuses:

```text
ACTIVE
INACTIVE
SUSPENDED
PENDING_VERIFICATION
DELETED
```

## 6.3 Token Strategy

Recommended:

```text
Short-lived access token
+
Longer-lived refresh token
```

Refresh:

```text
Access token expired
       |
Send refresh token
       |
Validate refresh token
       |
Check user status
       |
Rotate/issue access token
```

For web applications, consider secure HTTP-only cookies for refresh/session credentials.

## 6.4 Logout

```text
Logout request
     |
Invalidate/revoke refresh token/session
     |
Clear client session
```

## 6.5 Password Reset

```text
Forgot password
      |
Enter email/phone
      |
Create short-lived reset token
      |
Send reset message
      |
User opens reset flow
      |
Validate token
      |
Set new password
      |
Invalidate reset token
```

Do not reveal whether an email/phone exists.

---

# 7. User Profile Logic

## Patient Profile

Fields may include:

```text
user_id
date_of_birth
gender
profile_photo
address
city
state
country
emergency_contact
preferred_language
```

Medical information should only be stored if actually required by the product.

## Doctor Profile

```text
user_id
full_name
profile_photo
registration_number
qualification
specialization
experience_years
bio
languages
consultation_fee
clinic_name
clinic_address
clinic_location
consultation_types
verification_status
```

---

# 8. Doctor Search Logic

Search inputs:

```text
keyword
specialization
location
gender
language
minimum experience
maximum fee
minimum rating
consultation type
date
availability
```

Example:

```text
GET /doctors?
search=cardiologist
&specialization=cardiology
&location=calicut
&minExperience=5
&maxFee=1000
&rating=4
&date=2026-10-10
```

Backend flow:

```text
Receive filters
     |
Validate filters
     |
Build database query
     |
Apply indexes
     |
Apply availability condition if requested
     |
Sort
     |
Paginate
     |
Return results
```

---

# 9. Doctor Verification Logic

## Doctor Registration

```text
Doctor registers
       |
Upload documents
       |
Validate documents
       |
Create doctor
       |
verification_status = PENDING
       |
Admin notification
```

## Admin Review

```text
Admin opens pending doctor
       |
Review profile
       |
Review registration number
       |
Review documents
       |
      / \
   Approve Reject
      |      |
 VERIFIED  REJECTED
      |
Doctor becomes bookable
```

Rejection should store:

```text
rejection_reason
reviewed_by
reviewed_at
```

If resubmission is allowed:

```text
REJECTED
   |
Doctor updates documents
   |
PENDING
```

---

# 10. Specialization Logic

Specialization examples:

```text
Cardiology
Dermatology
Neurology
Pediatrics
Orthopedics
Gynecology
ENT
Dentistry
General Medicine
Psychiatry
Ophthalmology
Urology
```

Admin can:

- Create.
- Edit.
- Activate/deactivate.
- Reorder.
- Upload icon/image.

Do not hard-delete a specialization that is referenced by existing doctors unless a migration strategy exists.

---

# 11. Doctor Schedule System

The scheduling system should separate:

```text
Regular Weekly Schedule
+
Exceptions
+
Leave
+
Blocked Slots
+
Existing Appointments
```

Example regular schedule:

```text
Monday:
09:00 - 13:00
16:00 - 20:00

Tuesday:
09:00 - 13:00
16:00 - 20:00
```

---

# 12. Schedule Data Model

Example:

```text
doctor_availability

id
doctor_id
day_of_week
start_time
end_time
break_start
break_end
slot_duration
is_active
created_at
updated_at
```

Example:

```text
doctor_id = 101
day = MONDAY
start = 09:00
end = 13:00
break = none
slot_duration = 20
```

---

# 13. Doctor Leave Logic

Doctor can create leave:

```text
leave_start
leave_end
reason
status
```

Example:

```text
2026-10-12 -> 2026-10-15
```

During this period:

```text
No new slots
```

If appointments already exist, the system should follow a defined policy:

```text
Option A:
Prevent leave until affected appointments are handled.

Option B:
Allow leave and automatically flag affected appointments for rescheduling.
```

The selected policy should be configurable.

---

# 14. Blocked Slot Logic

Doctor can block:

```text
specific date
specific start time
specific time range
```

Example:

```text
2026-10-20
14:00 - 15:00
BLOCKED
```

Blocked slots must not be displayed as bookable.

---

# 15. Availability Calculation

Availability should be calculated using:

```text
Regular schedule
-
Doctor leave
-
Blocked slots
-
Existing appointments
-
Expired slots
=
Bookable slots
```

Formal model:

```text
BookableSlots =
ScheduleSlots
- LeaveSlots
- BlockedSlots
- ReservedSlots
- BookedSlots
```

---

# 16. Slot Generation Logic

Input:

```text
start = 10:00
end = 12:00
slotDuration = 20 minutes
```

Generate:

```text
10:00 - 10:20
10:20 - 10:40
10:40 - 11:00
11:00 - 11:20
11:20 - 11:40
11:40 - 12:00
```

If break:

```text
10:00 - 12:00
break = 10:40 - 11:00
```

Then:

```text
10:00 - 10:20
10:20 - 10:40

11:00 - 11:20
11:20 - 11:40
11:40 - 12:00
```

---

# 17. Slot Validation Logic

Before booking:

```text
1. Doctor exists?
2. Doctor is verified?
3. Doctor is active?
4. Date valid?
5. Date not in past?
6. Slot belongs to doctor schedule?
7. Doctor not on leave?
8. Slot not blocked?
9. Slot not already booked?
10. Slot not expired?
11. Consultation type supported?
12. Patient allowed to book?
```

If any validation fails:

```text
Reject booking
```

---

# 18. Timezone Logic

Store timestamps consistently, preferably in UTC.

Display them using the configured timezone.

```text
Database:
UTC

Application:
Convert to doctor/platform timezone
```

For a multi-location system, the appointment should retain the relevant timezone:

```text
appointment_timezone
```

Never assume the server's local timezone.

---

# 19. Appointment Creation Logic

Recommended sequence:

```text
Patient submits booking
       |
Authenticate patient
       |
Validate doctor
       |
Validate date/time
       |
Check availability
       |
Calculate server-side price
       |
Create temporary reservation/payment order
       |
Complete payment if required
       |
Verify payment server-side
       |
Atomically create appointment
       |
Reserve slot
       |
Create notification jobs
       |
Return confirmation
```

---

# 20. Double Booking Prevention

This is one of the most important rules.

Bad flow:

```text
Check slot
   |
Available
   |
Wait
   |
Insert appointment
```

Two requests can pass the check at the same time.

Correct strategy:

```text
Transaction
    |
Lock/unique constraint
    |
Verify slot
    |
Create appointment
    |
Commit
```

For PostgreSQL, use a database constraint/transaction strategy appropriate to the slot model.

Example logical uniqueness:

```text
doctor_id
+
appointment_date
+
start_time
+
active booking state
```

If the insert conflicts:

```text
Return:
SLOT_UNAVAILABLE
```

---

# 21. Appointment Status State Machine

Recommended states:

```text
PENDING_PAYMENT
      |
      v
CONFIRMED
  |       |
  |       +----> CANCELLED_BY_PATIENT
  |
  +----> CANCELLED_BY_DOCTOR
  |
  +----> RESCHEDULED
  |
  +----> COMPLETED
  |
  +----> NO_SHOW
```

Payment-related:

```text
PENDING_PAYMENT
      |
   payment
      |
   SUCCESS
      |
  CONFIRMED

PENDING_PAYMENT
      |
   payment
      |
   FAILED
      |
EXPIRED/CANCELLED
```

Only allow valid state transitions.

---

# 22. Appointment Types

```text
IN_PERSON
VIDEO
PHONE
```

Future:

```text
HOME_VISIT
EMERGENCY
FOLLOW_UP
```

Doctor profile should define supported types.

---

# 23. Appointment Details

Recommended fields:

```text
id
patient_id
doctor_id
appointment_date
start_time
end_time
timezone
consultation_type
status
reason
fee
currency
payment_id
notes
cancellation_reason
cancelled_by
created_at
updated_at
```

Avoid copying unnecessary sensitive medical data into appointment rows.

---

# 24. Booking Payment Logic

If payment is mandatory:

```text
Create booking attempt
       |
Create payment order
       |
Patient pays
       |
Gateway callback/webhook
       |
Server verifies payment
       |
Confirm appointment
```

If payment fails:

```text
Appointment remains unconfirmed
       |
Reservation expires
       |
Slot becomes available
```

---

# 25. Temporary Slot Hold

For gateways requiring time to complete payment:

```text
AVAILABLE
   |
HOLD
   |
+--+-------------+
|                |
PAYMENT SUCCESS  TIMEOUT/FAIL
|                |
BOOKED         AVAILABLE
```

Hold should have an expiry:

```text
hold_expires_at
```

Expired holds must not block slots indefinitely.

A background worker can clean expired holds.

---

# 26. Appointment Confirmation

After successful booking:

```text
Create appointment
Create payment record
Generate receipt
Create notification
Schedule reminders
Send confirmation
```

Notification channels:

```text
In-App
Email
Push
SMS (optional)
```

---

# 27. Appointment Cancellation Logic

Cancellation request:

```text
Authenticate
      |
Check appointment ownership/permission
      |
Check current status
      |
Check cancellation deadline
      |
Calculate refund
      |
Update appointment
      |
Create refund if required
      |
Release slot
      |
Notify patient/doctor
```

Example policy:

```text
More than 24 hours:
100% refund

12-24 hours:
50% refund

Less than 12 hours:
No refund
```

Actual policy must be configurable.

---

# 28. Cancellation by Doctor

If doctor cancels:

```text
Appointment -> CANCELLED_BY_DOCTOR
       |
Refund according to policy
       |
Notify patient
       |
Release slot
```

Doctor cancellation should be tracked for reporting.

---

# 29. Rescheduling Logic

```text
Request reschedule
      |
Validate appointment
      |
Validate reschedule policy
      |
Find new available slot
      |
Reserve new slot atomically
      |
Release old slot
      |
Update appointment
      |
Adjust payment/refund if needed
      |
Notify patient and doctor
```

Important:

```text
Do not release the old slot until the new slot has been successfully reserved.
```

This avoids losing both slots during a race/failure.

---

# 30. Appointment Completion

Doctor:

```text
Open appointment
     |
Start consultation
     |
Add notes
     |
Create prescription if needed
     |
Mark completed
```

When completed:

```text
appointment.status = COMPLETED
```

Then:

```text
Allow eligible review
Update doctor statistics
Update earnings
Generate medical record if enabled
Notify patient
```

---

# 31. No-Show Logic

No-show can be marked by authorized users or automatically according to policy.

Example:

```text
Appointment time passed
       |
Grace period passed
       |
Patient did not attend
       |
NO_SHOW
```

Do not automatically mark no-show unless the product has a clear attendance mechanism.

---

# 32. Doctor Earnings Logic

Example:

```text
Consultation fee = Rs.500
Platform commission = 10%

Commission = Rs.50
Doctor gross = Rs.450
```

Store calculated amounts on the transaction rather than recalculating historical transactions from current settings.

Fields:

```text
gross_amount
platform_fee
tax_amount (if applicable)
doctor_amount
currency
```

---

# 33. Payment Logic

Payment record:

```text
id
appointment_id
patient_id
doctor_id
gateway
order_id
transaction_id
amount
currency
status
paid_at
created_at
updated_at
```

Statuses:

```text
CREATED
PENDING
SUCCESS
FAILED
REFUND_PENDING
REFUNDED
PARTIALLY_REFUNDED
```

---

# 34. Payment Security

Rules:

- Never trust payment amount from frontend.
- Calculate amount on backend.
- Verify gateway signature/server response.
- Handle gateway webhooks.
- Make webhook processing idempotent.
- Store gateway transaction IDs.
- Do not store raw card details.
- Restrict payment admin permissions.
- Log payment state changes without sensitive secrets.

---

# 35. Refund Logic

```text
Cancellation
    |
Determine refund policy
    |
Calculate refund amount
    |
Create refund record
    |
Send refund request
    |
Gateway confirms
    |
Update refund
    |
Notify patient
```

Refund states:

```text
PENDING
PROCESSING
SUCCESS
FAILED
```

Never issue the same refund twice.

Use an idempotency key/reference.

---

# 36. Prescription Logic

Doctor creates prescription after/within consultation:

```text
Appointment
    |
Consultation
    |
Create prescription
    |
Add medicines
    |
Save
    |
Publish
    |
Notify patient
```

Prescription:

```text
prescription_id
appointment_id
doctor_id
patient_id
diagnosis
instructions
follow_up_date
created_at
```

Medicine:

```text
medicine_name
dosage
frequency
duration
route
instructions
```

---

# 37. Medical Record Logic

Possible record types:

```text
CONSULTATION
PRESCRIPTION
LAB_REPORT
MEDICAL_DOCUMENT
DIAGNOSIS
```

Access:

```text
Patient -> own records
Doctor -> records required for authorized care
Admin -> limited operational access only
```

Admin should not automatically have unrestricted access to medical data. Apply least privilege and applicable privacy requirements.

---

# 38. Review Logic

Only eligible patients should review.

Eligibility:

```text
patient_id matches appointment.patient_id
AND
appointment.status = COMPLETED
AND
appointment date is valid according to policy
AND
review does not already exist
```

Rating:

```text
1
2
3
4
5
```

Admin moderation:

```text
VISIBLE
HIDDEN
REPORTED
REMOVED
```

---

# 39. Complaint Logic

Patient creates complaint:

```text
OPEN
```

Admin assigns:

```text
IN_PROGRESS
```

Resolution:

```text
RESOLVED
```

Other:

```text
REJECTED
```

Complaint fields:

```text
id
created_by
appointment_id
subject
description
priority
status
assigned_admin
resolution
created_at
updated_at
```

---

# 40. Notification Logic

Events:

```text
ACCOUNT_CREATED
DOCTOR_VERIFIED
APPOINTMENT_CREATED
APPOINTMENT_CONFIRMED
APPOINTMENT_RESCHEDULED
APPOINTMENT_CANCELLED
PAYMENT_SUCCESS
PAYMENT_FAILED
REFUND_SUCCESS
APPOINTMENT_REMINDER
PRESCRIPTION_CREATED
COMPLAINT_UPDATED
```

Notification record:

```text
id
user_id
type
title
message
data
read_at
created_at
```

---

# 41. Reminder Logic

Example:

```text
Appointment:
2026-10-20 10:00

Reminder jobs:
24 hours before
1 hour before
15 minutes before
```

Before sending each reminder:

```text
Does appointment still exist?
Is status still CONFIRMED?
Has reminder already been sent?
Is reminder time valid?
```

If cancelled:

```text
Do not send reminder.
```

---

# 42. Background Job Architecture

```text
Application
    |
Create Job
    |
Redis Queue
    |
Worker
    |
Process Job
    |
Update status/log
```

Jobs:

```text
appointment-reminder
email
push-notification
sms
payment-reconciliation
refund
expired-hold-cleanup
report-generation
```

Jobs should be retryable and idempotent.

---

# 43. Patient Application Pages

```text
/
+-- Home
+-- Doctors
+-- Doctor Details
+-- Login
+-- Register
+-- Forgot Password
+-- Reset Password
+-- Booking
+-- Payment
+-- Booking Success
+-- My Appointments
+-- Appointment Details
+-- Medical Records
+-- Prescriptions
+-- Notifications
+-- Profile
+-- Settings
+-- Complaints
```

---

# 44. Doctor Application Pages

```text
/doctor
+-- Dashboard
+-- Profile
+-- Verification
+-- Appointments
+-- Appointment Details
+-- Availability
+-- Leaves
+-- Blocked Slots
+-- Patients
+-- Consultation
+-- Prescriptions
+-- Earnings
+-- Reviews
+-- Notifications
+-- Settings
```

---

# 45. Admin Panel Pages

```text
/admin

+-- Login
+-- Dashboard
|
+-- Users
|   +-- Patients
|   +-- Doctors
|   +-- Suspended Users
|
+-- Doctors
|   +-- All Doctors
|   +-- Pending Verification
|   +-- Approved
|   +-- Rejected
|   +-- Suspended
|
+-- Specializations
|
+-- Appointments
|
+-- Payments
|
+-- Refunds
|
+-- Reviews
|
+-- Complaints
|
+-- Coupons
|
+-- Notifications
|
+-- Reports
|
+-- CMS
|
+-- Settings
|
+-- Admin Users
|
+-- Audit Logs
```

---

# 46. Admin Dashboard Logic

Metrics:

```text
Total Patients
Total Doctors
Verified Doctors
Pending Doctors
Today's Appointments
Upcoming Appointments
Completed Appointments
Cancelled Appointments
Revenue
Platform Commission
Refunds
Open Complaints
```

Dashboard date filters:

```text
Today
Yesterday
Last 7 days
Last 30 days
This month
Custom range
```

Charts:

```text
Appointments over time
Revenue over time
New users
New doctors
Top specializations
Cancellation rate
Payment success rate
```

---

# 47. Admin User Management

Admin can:

```text
Search
Filter
View
Activate
Deactivate
Suspend
Restore
```

Admin must not change sensitive user information without an appropriate permission.

Suspension flow:

```text
Select user
     |
Enter reason
     |
Confirm
     |
Account -> SUSPENDED
     |
Invalidate active sessions if required
     |
Audit log
```

---

# 48. Admin Doctor Management

Actions:

```text
View doctor
Verify
Reject
Suspend
Restore
Edit permitted profile fields
View documents
View appointments
View earnings
View reviews
```

Every critical action should create an audit event.

---

# 49. Admin Appointment Management

Filters:

```text
Date
Doctor
Patient
Status
Payment Status
Consultation Type
Location
```

Actions:

```text
View
Cancel
Reschedule
View payment
View refund
Export
```

Admin must respect appointment state transitions and refund policies.

---

# 50. Admin Payment Management

Admin table:

```text
Transaction ID
Appointment ID
Patient
Doctor
Gross Amount
Platform Fee
Doctor Amount
Gateway
Status
Created At
```

Actions:

```text
View details
Initiate eligible refund
Export
```

---

# 51. Admin Refund Management

Admin sees:

```text
Refund ID
Payment ID
Appointment
Patient
Amount
Reason
Status
Requested At
Processed At
```

Actions:

```text
Approve
Reject
Retry failed refund
View gateway response
```

Do not allow duplicate successful refunds.

---

# 52. Admin Review Management

Admin can:

```text
View reviews
Filter
Search
Hide
Restore
Remove according to policy
Handle reports
```

Every moderation action should be audited.

---

# 53. Admin Complaint Management

Dashboard:

```text
Open
In Progress
High Priority
Resolved
```

Flow:

```text
Complaint
   |
Assign admin
   |
Investigate
   |
Add internal notes
   |
Communicate with user if supported
   |
Resolve
```

---

# 54. Admin Coupon Management

Coupon fields:

```text
code
discount_type
discount_value
minimum_order
maximum_discount
usage_limit
per_user_limit
start_at
expires_at
applicable_doctors
applicable_specializations
status
```

Validation:

```text
Current time >= start_at
AND
Current time < expires_at
AND
usage < usage_limit
AND
user usage < per_user_limit
AND
order meets minimum
AND
doctor/specialization is eligible
```

Coupon redemption should be atomic.

---

# 55. Admin CMS

Content:

```text
Homepage banners
About page
FAQ
Terms
Privacy Policy
Cancellation Policy
Contact information
Help content
```

CMS should support:

```text
Draft
Published
Archived
```

Publishing should be permission-controlled.

---

# 56. Admin Settings

Settings:

```text
Platform name
Logo
Currency
Timezone
Default slot duration
Cancellation window
Refund policy
Platform commission
Tax configuration
Payment configuration
Email configuration
Notification configuration
Maintenance mode
```

Critical setting changes:

```text
Admin authentication
+
Permission check
+
Validation
+
Audit log
```

---

# 57. Admin Audit Logs

Track:

```text
Who
What
When
Which resource
Old value
New value
IP
User agent
```

Example:

```text
Admin: 55
Action: DOCTOR_APPROVED
Resource: doctor_101
Time: 2026-10-04 10:20 UTC
```

Audit logs should generally be append-only.

---

# 58. Database Tables

Recommended core tables:

```text
users
patients
doctors
specializations
doctor_specializations
doctor_availability
doctor_leaves
doctor_blocked_slots
appointments
appointment_holds
payments
refunds
prescriptions
prescription_items
medical_records
reviews
complaints
notifications
notification_deliveries
coupons
coupon_redemptions
admin_users
admin_roles
admin_permissions
role_permissions
audit_logs
```

---

# 59. Important Database Relationships

```text
users
 |
 +---- patients
 |
 +---- doctors
 |
 +---- admin_users

doctors
 |
 +---- doctor_availability
 +---- doctor_leaves
 +---- doctor_blocked_slots
 +---- appointments
 +---- doctor_specializations
 |
specializations
 |
 +---- doctor_specializations

patients
 |
 +---- appointments
 +---- reviews
 +---- medical_records

appointments
 |
 +---- payments
 +---- refunds
 +---- prescriptions
 +---- reviews
```

---

# 60. Recommended Database Constraints

Examples:

```text
users.email UNIQUE
users.phone UNIQUE where appropriate

doctor registration number UNIQUE where applicable

doctor_specializations:
UNIQUE(doctor_id, specialization_id)

appointment booking:
unique active booking for doctor/date/start time

coupon:
unique code
```

Use database constraints in addition to application validation.

---

# 61. Database Indexes

Important indexes:

```text
users(email)
users(phone)
doctors(verification_status)
doctors(specialization)
doctor_availability(doctor_id, day_of_week)
appointments(doctor_id, appointment_date)
appointments(patient_id, appointment_date)
appointments(status)
payments(status)
payments(transaction_id)
notifications(user_id, read_at)
reviews(doctor_id)
complaints(status)
audit_logs(actor_id, created_at)
```

Add indexes based on actual query patterns and query plans.

---

# 62. API Structure

```text
/api/v1/auth
/api/v1/users
/api/v1/patients
/api/v1/doctors
/api/v1/specializations
/api/v1/availability
/api/v1/appointments
/api/v1/payments
/api/v1/refunds
/api/v1/prescriptions
/api/v1/medical-records
/api/v1/reviews
/api/v1/complaints
/api/v1/notifications
/api/v1/coupons
/api/v1/admin
/api/v1/reports
/api/v1/settings
```

---

# 63. Authentication APIs

```http
POST /api/v1/auth/register
POST /api/v1/auth/login
POST /api/v1/auth/logout
POST /api/v1/auth/refresh
POST /api/v1/auth/forgot-password
POST /api/v1/auth/reset-password
POST /api/v1/auth/verify-email
```

---

# 64. Doctor APIs

```http
GET    /api/v1/doctors
GET    /api/v1/doctors/:id
GET    /api/v1/doctors/:id/availability
POST   /api/v1/doctors/profile
PATCH  /api/v1/doctors/profile
POST   /api/v1/doctors/documents
```

---

# 65. Schedule APIs

```http
GET    /api/v1/doctors/me/availability
POST   /api/v1/doctors/me/availability
PATCH  /api/v1/doctors/me/availability/:id
DELETE /api/v1/doctors/me/availability/:id

POST   /api/v1/doctors/me/leaves
DELETE /api/v1/doctors/me/leaves/:id

POST   /api/v1/doctors/me/blocked-slots
DELETE /api/v1/doctors/me/blocked-slots/:id
```

---

# 66. Appointment APIs

```http
POST   /api/v1/appointments
GET    /api/v1/appointments
GET    /api/v1/appointments/:id
POST   /api/v1/appointments/:id/cancel
POST   /api/v1/appointments/:id/reschedule
POST   /api/v1/appointments/:id/complete
POST   /api/v1/appointments/:id/no-show
```

---

# 67. Payment APIs

```http
POST /api/v1/payments/create-order
POST /api/v1/payments/verify
POST /api/v1/payments/webhook
GET  /api/v1/payments/:id
POST /api/v1/payments/:id/refund
```

---

# 68. Prescription APIs

```http
POST  /api/v1/prescriptions
GET   /api/v1/prescriptions
GET   /api/v1/prescriptions/:id
PATCH /api/v1/prescriptions/:id
```

---

# 69. Review APIs

```http
POST   /api/v1/reviews
GET    /api/v1/doctors/:doctorId/reviews
PATCH  /api/v1/reviews/:id
DELETE /api/v1/reviews/:id
POST   /api/v1/reviews/:id/report
```

---

# 70. Admin APIs

```http
GET /api/v1/admin/dashboard

GET /api/v1/admin/users
GET /api/v1/admin/doctors
GET /api/v1/admin/doctors/pending
POST /api/v1/admin/doctors/:id/approve
POST /api/v1/admin/doctors/:id/reject
POST /api/v1/admin/doctors/:id/suspend

GET /api/v1/admin/appointments
POST /api/v1/admin/appointments/:id/cancel
POST /api/v1/admin/appointments/:id/reschedule

GET /api/v1/admin/payments
GET /api/v1/admin/refunds

GET /api/v1/admin/reviews
POST /api/v1/admin/reviews/:id/moderate

GET /api/v1/admin/complaints
PATCH /api/v1/admin/complaints/:id

GET /api/v1/admin/reports
GET /api/v1/admin/audit-logs
```

---

# 71. API Response Standard

Success:

```json
{
  "success": true,
  "message": "Appointment created successfully",
  "data": {
    "id": "appointment_id"
  }
}
```

Error:

```json
{
  "success": false,
  "message": "Selected slot is no longer available",
  "code": "SLOT_UNAVAILABLE",
  "errors": []
}
```

Recommended HTTP statuses:

```text
200 OK
201 Created
204 No Content
400 Bad Request
401 Unauthorized
403 Forbidden
404 Not Found
409 Conflict
422 Unprocessable Entity
429 Too Many Requests
500 Internal Server Error
```

---

# 72. Validation Strategy

Validate at:

```text
Frontend
+
Backend
+
Database
```

Never depend on frontend validation for security.

Validate:

```text
Email
Phone
Password
Doctor ID
Patient ID
Specialization
Date
Time
Slot
Fee
Coupon
Payment
File
```

---

# 73. Error Handling

Use centralized error handling:

```text
Request
 |
Router
 |
Controller
 |
Service
 |
Error
 |
Global Error Middleware
 |
Standard Response
```

Do not expose in production:

```text
Stack traces
Database credentials
Internal filesystem paths
Secrets
Raw provider errors containing sensitive information
```

Use structured error codes:

```text
INVALID_CREDENTIALS
ACCOUNT_SUSPENDED
DOCTOR_NOT_FOUND
DOCTOR_NOT_VERIFIED
SLOT_UNAVAILABLE
APPOINTMENT_NOT_FOUND
INVALID_STATUS_TRANSITION
PAYMENT_FAILED
REFUND_FAILED
FORBIDDEN
```

---

# 74. File Upload Logic

Possible files:

```text
Doctor certificates
Doctor ID documents
Profile photos
Medical reports
Lab reports
Prescription attachments
```

Flow:

```text
Upload
 |
Authentication
 |
Authorization
 |
MIME/type validation
 |
Size validation
 |
Virus/security scanning if required
 |
Object storage
 |
Store metadata
 |
Return secure reference
```

Private medical files should not be publicly accessible.

Use short-lived signed URLs when appropriate.

---

# 75. Security Architecture

Implement:

```text
HTTPS
Password hashing
JWT/session security
RBAC
Resource ownership checks
Rate limiting
CORS
Helmet/security headers
Input validation
File validation
Audit logging
Secret management
Database access control
```

For sensitive healthcare data:

```text
Least privilege
Encryption in transit
Encryption at rest where appropriate
Strict access controls
Auditability
Data retention policies
Privacy review
```

---

# 76. Authorization Rules

Example:

```text
Patient A requests Patient B's medical record
        |
Check ownership
        |
FAIL
        |
403 Forbidden
```

Doctor:

```text
Doctor A requests Patient B record
        |
Check whether doctor has an authorized care relationship
        |
Allow/Deny according to policy
```

Admin:

```text
Admin accesses sensitive record
        |
Check explicit permission
        |
Log access
```

Do not assume that being an admin automatically means unrestricted medical-data access.

---

# 77. Rate Limiting

Apply stricter limits to:

```text
Login
Password reset
OTP
Registration
Payment creation
File upload
Public search
Admin login
```

Example conceptual policy:

```text
Authentication:
low request threshold

Search:
higher threshold

Admin:
strict threshold
```

Actual limits should be load-tested and tuned.

---

# 78. Caching Strategy

Good candidates:

```text
Specializations
Public doctor search
CMS content
System configuration
```

Do not blindly cache:

```text
Private medical records
Sensitive appointment data
Payment status
Permission-sensitive responses
```

Invalidate cache when source data changes.

---

# 79. Search Performance

For small/medium scale:

```text
PostgreSQL indexes
Full-text search
```

For larger scale:

```text
OpenSearch / Elasticsearch
```

Always start with the simplest solution that meets requirements.

---

# 80. Pagination

Example:

```http
GET /api/v1/admin/doctors?page=1&limit=20
```

Response:

```json
{
  "success": true,
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 125,
    "totalPages": 7
  }
}
```

Use pagination for large lists.

---

# 81. Sorting and Filtering

Example:

```http
GET /api/v1/admin/appointments?
status=CONFIRMED
&doctorId=101
&dateFrom=2026-10-01
&dateTo=2026-10-31
&sort=-createdAt
&page=1
&limit=20
```

Always whitelist sortable fields to avoid unsafe query construction.

---

# 82. Reporting Logic

Reports should be generated from authoritative transaction data.

Reports:

```text
Daily appointments
Monthly appointments
Revenue
Platform commission
Doctor earnings
Refunds
Cancellation rate
No-show rate
New patients
New doctors
Top doctors
Top specializations
```

Date filtering must use a clearly defined timezone.

---

# 83. Export Logic

Exports:

```text
CSV
XLSX
PDF
```

For large reports:

```text
Admin requests export
      |
Create background job
      |
Generate file
      |
Store securely
      |
Notify admin
      |
Temporary download link
```

Do not generate huge reports synchronously inside a normal HTTP request.

---

# 84. Doctor Earnings and Payouts

If payouts are supported:

```text
Appointment completed
       |
Payment settled
       |
Calculate doctor amount
       |
Add to payable balance
       |
Payout cycle
       |
Transfer
       |
Mark payout completed
```

Possible payout statuses:

```text
PENDING
PROCESSING
PAID
FAILED
ON_HOLD
```

Payout logic should be separated from appointment completion.

---

# 85. Clinic / Multiple Locations

If doctors can work in multiple clinics, use:

```text
clinics
doctor_clinics
clinic_schedules
```

Appointment should reference:

```text
clinic_id
```

Then availability can depend on:

```text
doctor
+
clinic
+
date
+
schedule
```

---

# 86. Multiple Doctors / Group Practice

For larger systems:

```text
organizations
clinics
departments
doctors
```

Possible hierarchy:

```text
Organization
   |
Clinic
   |
Department
   |
Doctor
```

This is optional for MVP.

---

# 87. Video Consultation Logic

If video consultations are supported:

```text
Appointment confirmed
      |
Generate secure consultation session
      |
Store session reference
      |
Before appointment:
send join link
      |
Patient joins
Doctor joins
      |
Consultation
      |
End session
      |
Mark completion
```

Do not expose permanent public meeting links.

---

# 88. Appointment Access Window

For video:

```text
Before start:
Join disabled or waiting room

Within configured window:
Join enabled

After appointment:
Join disabled
```

Example:

```text
Appointment: 10:00

Join window:
09:50 - 10:30
```

Actual policy should be configurable.

---

# 89. Doctor Dashboard Data

Cards:

```text
Today's Appointments
Upcoming
Completed
Cancelled
Patients
Revenue
```

Tables:

```text
Today's schedule
Upcoming appointments
Recent patients
Recent reviews
Recent transactions
```

Charts:

```text
Appointments
Revenue
Patient count
```

---

# 90. Patient Dashboard Data

Cards:

```text
Upcoming Appointment
Completed Appointments
Prescriptions
Unread Notifications
```

Sections:

```text
Upcoming appointment
Recommended doctors
Recent medical records
Recent prescriptions
```

---

# 91. Admin Dashboard Data

Cards:

```text
Total users
Total doctors
Pending verifications
Today's appointments
Monthly revenue
Open complaints
Pending refunds
```

Charts:

```text
Appointments
Revenue
Users
Doctors
Cancellations
```

---

# 92. State Transition Rules

Examples:

```text
PENDING_PAYMENT -> CONFIRMED
PENDING_PAYMENT -> EXPIRED

CONFIRMED -> RESCHEDULED
CONFIRMED -> CANCELLED_BY_PATIENT
CONFIRMED -> CANCELLED_BY_DOCTOR
CONFIRMED -> COMPLETED
CONFIRMED -> NO_SHOW

RESCHEDULED -> CONFIRMED
```

Do not allow:

```text
COMPLETED -> CONFIRMED
REFUNDED -> CONFIRMED
```

unless there is a specific administrative correction workflow.

---

# 93. Idempotency

Use idempotency for:

```text
Payment creation
Payment webhooks
Refund creation
Appointment confirmation where retries are possible
Notification jobs
```

Example:

```text
gateway_event_id
```

Before processing:

```text
Already processed?
    |
 YES -> Return existing result
 NO  -> Process and store event
```

---

# 94. Webhook Logic

```text
Gateway webhook
      |
Authenticate/verify signature
      |
Check event ID
      |
If already processed -> return success
      |
Process event transactionally
      |
Update payment
      |
Update appointment if appropriate
      |
Create notifications
      |
Store processed event
      |
Return success
```

Webhook handlers must be safe for retries.

---

# 95. Maintenance Mode

Admin can enable:

```text
MAINTENANCE_MODE = true
```

Behavior:

```text
Public pages:
show maintenance notice

Existing sessions:
restricted depending on policy

Admin:
remains accessible
```

Do not allow new appointments during maintenance unless explicitly intended.

---

# 96. Soft Delete

Prefer soft deletion for important business records.

Example:

```text
deleted_at
```

Use soft deletion for:

```text
Users
Doctors
Specializations
CMS records
Coupons
```

Do not silently destroy financial or audit history.

---

# 97. Data Retention

Define retention policies for:

```text
Appointments
Payments
Medical records
Documents
Audit logs
Notifications
Temporary files
```

Retention requirements should be based on the target jurisdiction and applicable legal/privacy requirements.

---

# 98. Testing Strategy

## Unit Tests

Test:

```text
Slot generation
Availability calculation
Refund calculation
Commission calculation
Coupon validation
Permission checks
Status transitions
```

## Integration Tests

Test:

```text
Registration
Login
Doctor verification
Availability
Booking
Payment
Refund
Prescription
Review
Admin actions
```

## E2E Tests

Main flow:

```text
Patient registration
   |
Login
   |
Search doctor
   |
Select doctor
   |
Select date
   |
Select slot
   |
Payment
   |
Confirmation
   |
Reminder
   |
Consultation
   |
Prescription
   |
Review
```

---

# 99. Critical Test Cases

## Booking

```text
[ ] Valid slot can be booked
[ ] Already booked slot cannot be booked
[ ] Two concurrent booking requests cannot both succeed
[ ] Doctor leave prevents booking
[ ] Blocked slot prevents booking
[ ] Past date cannot be booked
[ ] Inactive doctor cannot be booked
[ ] Unverified doctor cannot be booked
[ ] Payment failure does not confirm appointment
```

## Cancellation

```text
[ ] Valid cancellation succeeds
[ ] Invalid status cannot be cancelled
[ ] Refund calculated correctly
[ ] Slot released
[ ] Notification sent
[ ] Duplicate refund prevented
```

## Rescheduling

```text
[ ] New slot must be available
[ ] Old slot remains protected until new slot is reserved
[ ] Old slot is released after successful reschedule
[ ] Payment/refund adjustment follows policy
```

## Security

```text
[ ] Patient cannot access another patient
[ ] Doctor cannot access unauthorized data
[ ] Patient cannot access admin APIs
[ ] Suspended users cannot authenticate
[ ] Expired tokens rejected
[ ] Invalid webhook rejected
```

---

# 100. Performance Requirements

Target examples should be defined and measured rather than assumed.

Monitor:

```text
API p50
API p95
API p99
Database query latency
Queue latency
Search latency
Booking transaction latency
Payment verification latency
```

Optimize using:

```text
Indexes
Pagination
Caching
Connection pooling
Background jobs
Query optimization
CDN
Code splitting
```

---

# 101. Docker Architecture

Services:

```text
frontend
admin
backend
worker
postgres
redis
nginx
```

Development:

```bash
docker compose up
```

Production:

```bash
docker compose -f docker-compose.prod.yml up -d
```

---

# 102. CI/CD Pipeline

```text
Developer
   |
Git Push
   |
GitHub
   |
CI
 +------------------+
 | Install          |
 | Lint             |
 | Test             |
 | Build            |
 +------------------+
   |
Docker Build
   |
Container Registry
   |
Deployment
   |
Health Check
   |
Production
```

Recommended workflows:

```text
frontend-ci.yml
admin-ci.yml
backend-ci.yml
docker.yml
deploy.yml
```

---

# 103. Deployment

Possible architecture:

```text
DNS
 |
Cloudflare
 |
Nginx / Load Balancer
 |
+----------+----------+
|                     |
Frontend             API
                       |
                 +-----+-----+
                 |           |
             PostgreSQL    Redis
                 |
              Storage
```

Environment secrets must be stored in the deployment platform's secret manager.

---

# 104. Health Checks

Endpoints:

```http
GET /health
GET /health/live
GET /health/ready
```

Readiness can check:

```text
Database
Redis
Critical dependencies
```

Liveness should remain lightweight.

---

# 105. Monitoring

Monitor:

```text
CPU
RAM
Disk
Database
Redis
API latency
Error rate
HTTP 5xx
Queue failures
Payment failures
Booking failures
Uptime
```

Possible tools:

```text
Sentry
Prometheus
Grafana
CloudWatch
UptimeRobot
```

---

# 106. Logging

Structured logs should include:

```text
timestamp
request_id
method
path
status
duration
user_id where appropriate
error_code
```

Never log:

```text
passwords
tokens
payment secrets
full medical documents
sensitive personal data unnecessarily
```

---

# 107. Backup Strategy

Database:

```text
Daily backup
Weekly backup
Monthly backup
```

Also protect:

```text
Uploaded documents
Critical configuration
Audit logs
```

Backups should be:

```text
Encrypted
Access controlled
Tested
Versioned where appropriate
```

---

# 108. Disaster Recovery

Document:

```text
Database restore
Application redeployment
Storage restore
DNS recovery
Secret recovery
Rollback
```

Define:

```text
RPO
RTO
```

Example policy should be chosen according to business requirements, not copied blindly.

---

# 109. Privacy and Healthcare Data

The platform may handle sensitive healthcare information.

Requirements:

- Least-privilege access.
- Strong authentication.
- Secure transport.
- Private document storage.
- Audit access to sensitive records.
- Avoid medical details in push notifications.
- Define retention/deletion rules.
- Review applicable healthcare and privacy regulations before production launch.
- Obtain legal/security review for the deployment jurisdiction.

---

# 110. API Security

Use:

```text
HTTPS
Helmet/security headers
CORS allowlist
Rate limiting
Request size limits
Schema validation
Authentication middleware
Authorization middleware
Audit logging
```

For admin endpoints:

```text
Authentication
+
Permission
+
Resource validation
+
Audit log
```

---

# 111. Frontend Security

Do not:

```text
Store secrets in frontend
Trust frontend role values
Trust frontend payment amount
Expose private storage URLs permanently
Render untrusted HTML
```

Do:

```text
Validate forms
Use secure auth/session handling
Handle token expiration
Protect routes
Use permission-aware UI
Still enforce all permissions on backend
```

---

# 112. Suggested Folder Structure

```text
doctor-appointment-system/

├── apps/
│   ├── patient-web/
│   └── admin-web/
│
├── backend/
│   └── src/
│       ├── config/
│       ├── controllers/
│       ├── services/
│       ├── repositories/
│       ├── models/
│       ├── routes/
│       ├── middleware/
│       ├── validators/
│       ├── jobs/
│       ├── events/
│       ├── utils/
│       └── types/
│
├── prisma/
│   ├── schema.prisma
│   └── migrations/
│
├── docker/
├── nginx/
├── docs/
├── tests/
├── .github/
│   └── workflows/
│
├── docker-compose.yml
└── README.md
```

---

# 113. Recommended Backend Layering

```text
Route
  |
Controller
  |
Service
  |
Repository
  |
Database
```

Example:

```text
POST /appointments
       |
AppointmentController
       |
AppointmentService
       |
AvailabilityService
       |
PaymentService
       |
AppointmentRepository
       |
PostgreSQL
```

Controllers should remain thin. Business rules belong primarily in services/domain logic.

---

# 114. MVP Scope

## Patient

```text
Registration
Login
Doctor Search
Doctor Profile
Availability
Booking
Payment
Cancellation
Notifications
```

## Doctor

```text
Login
Profile
Verification
Availability
Appointments
Consultation
Earnings
```

## Admin

```text
Dashboard
Patients
Doctors
Doctor Verification
Appointments
Payments
Refunds
Reviews
Reports
```

---

# 115. Phase 2 Features

```text
Prescriptions
Medical Records
Advanced Notifications
Coupons
Advanced Analytics
Video Consultation
Doctor Payouts
Multiple Clinics
Advanced Search
```

---

# 116. Phase 3 Features

```text
Organizations
Hospital/Clinic Management
Multi-location Doctors
Advanced Reporting
Advanced RBAC
Microservices only if justified by scale
Dedicated Search Engine
Advanced Fraud Detection
AI features if clinically and legally appropriate
```

---

# 117. Development Roadmap

```text
PHASE 1
Project Setup
        |
PHASE 2
Database + Architecture
        |
PHASE 3
Authentication + RBAC
        |
PHASE 4
Patient Module
        |
PHASE 5
Doctor Module
        |
PHASE 6
Availability Engine
        |
PHASE 7
Appointment Engine
        |
PHASE 8
Payment + Refund
        |
PHASE 9
Notifications + Jobs
        |
PHASE 10
Consultation + Prescription
        |
PHASE 11
Reviews + Complaints
        |
PHASE 12
Admin Panel
        |
PHASE 13
Reports
        |
PHASE 14
Testing
        |
PHASE 15
Docker
        |
PHASE 16
CI/CD
        |
PHASE 17
Cloud Deployment
        |
PHASE 18
Monitoring + Backup
        |
PRODUCTION
```

---

# 118. Production Checklist

```text
[ ] Authentication complete
[ ] Password reset complete
[ ] RBAC complete
[ ] Doctor verification complete
[ ] Schedule management complete
[ ] Slot generation tested
[ ] Double booking prevention tested
[ ] Appointment state machine tested
[ ] Cancellation policy tested
[ ] Rescheduling tested
[ ] Payment server verification tested
[ ] Webhooks tested
[ ] Refunds tested
[ ] Notifications tested
[ ] Reminder jobs tested
[ ] Prescription access tested
[ ] Medical-record access tested
[ ] Reviews tested
[ ] Complaints tested
[ ] Admin permissions tested
[ ] Audit logs enabled
[ ] File uploads secured
[ ] Rate limiting enabled
[ ] HTTPS enabled
[ ] Database indexes reviewed
[ ] Database backups configured
[ ] Restore tested
[ ] Monitoring configured
[ ] Alerts configured
[ ] Health checks configured
[ ] CI/CD configured
[ ] Production secrets secured
[ ] E2E tests passed
[ ] Security review completed
[ ] Privacy/legal review completed
[ ] Disaster recovery tested
```

---

# 119. Complete Booking Flow

This is the most important end-to-end business flow.

```text
PATIENT
  |
  | Search doctor
  v
DOCTOR PROFILE
  |
  | Select consultation type
  v
DATE
  |
  | Load availability
  v
SLOT
  |
  | Validate
  v
TEMPORARY HOLD
  |
  | Create payment order
  v
PAYMENT
  |
  +---- FAILED ----> Release hold
  |
  +---- SUCCESS
          |
          v
SERVER-SIDE VERIFICATION
          |
          v
ATOMIC APPOINTMENT CREATION
          |
          v
CONFIRMED
          |
    +-----+------+------+
    |            |      |
  Email         Push   In-App
    |
Reminder Jobs
    |
Appointment Day
    |
Consultation
    |
Prescription/Notes
    |
COMPLETED
    |
Review + Earnings
```

---

# 120. Final Architecture Summary

```text
                         DOCTOR APPOINTMENT PLATFORM
                                      |
              +-----------------------+-----------------------+
              |                       |                       |
           PATIENT                  DOCTOR                  ADMIN
              |                       |                       |
              +-----------------------+-----------------------+
                                      |
                               React Applications
                                      |
                                    Nginx
                                      |
                              Node.js / Express
                                      |
       +------------------------------+------------------------------+
       |              |               |               |              |
      Auth       Appointment       Payment       Notification      Admin
       |              |               |               |              |
       +--------------+---------------+---------------+--------------+
                                      |
                              Service / Domain Layer
                                      |
                              Repository Layer
                                      |
                       +--------------+--------------+
                       |                             |
                   PostgreSQL                      Redis
                       |                             |
                  Business Data                  Queues
                       |                             |
                  Object Storage                 Workers
                       |
              External Integrations
          Payment / Email / Push / Video
```

---

# 121. Definition of Done

The system is ready for production only when:

1. Patient authentication works.
2. Doctor authentication and verification work.
3. Admin authentication and permissions work.
4. Doctor schedules can be configured.
5. Availability is calculated correctly.
6. Slot booking is transaction-safe.
7. Double booking is prevented.
8. Payment is verified server-side.
9. Payment webhooks are idempotent.
10. Cancellation and refund rules work.
11. Rescheduling safely reserves the new slot before releasing the old slot.
12. Doctor consultations work.
13. Prescription access is protected.
14. Medical-record access is protected.
15. Notifications and reminders are reliable.
16. Reviews are restricted to eligible appointments.
17. Admin can manage platform entities.
18. Admin actions are audited.
19. Reports are accurate.
20. Critical APIs are tested.
21. E2E booking flow passes.
22. Security controls are enabled.
23. Database backups work.
24. Restore procedure has been tested.
25. Monitoring and alerts work.
26. CI/CD deployment is repeatable.
27. HTTPS is enabled.
28. Production secrets are protected.
29. Privacy and healthcare compliance requirements have been reviewed for the target jurisdiction.
30. Production incident and recovery procedures are documented.

---

# 122. Recommended Implementation Order

Start development in exactly this dependency order:

```text
1. Repository + project setup
2. Database schema
3. Authentication
4. RBAC
5. User profiles
6. Specializations
7. Doctor registration
8. Doctor verification
9. Doctor schedule
10. Availability engine
11. Appointment state machine
12. Slot reservation
13. Payment
14. Appointment confirmation
15. Cancellation
16. Rescheduling
17. Notifications
18. Background jobs
19. Doctor consultation
20. Prescription
21. Medical records
22. Reviews
23. Complaints
24. Doctor earnings
25. Admin dashboard
26. Admin management modules
27. Reports
28. CMS/settings
29. Audit logs
30. Testing
31. Docker
32. CI/CD
33. Deployment
34. Monitoring
35. Backup/recovery
36. Production launch
```

---

# 123. Documentation Maintenance

This document should be updated whenever:

- A database model changes.
- An API changes.
- A business rule changes.
- A payment provider changes.
- Appointment status changes.
- Admin permissions change.
- Security architecture changes.
- Deployment architecture changes.

Recommended versioning:

```text
v1.0.0
v1.1.0
v1.2.0
v2.0.0
```

Maintain a changelog:

```text
CHANGELOG.md
```

---

# 124. Suggested Additional Documentation Files

After implementation begins, split this master document into:

```text
docs/

01-overview.md
02-functional-requirements.md
03-non-functional-requirements.md
04-user-roles-and-permissions.md
05-system-architecture.md
06-database-design.md
07-authentication.md
08-patient-module.md
09-doctor-module.md
10-doctor-verification.md
11-scheduling-and-availability.md
12-appointment-engine.md
13-payment.md
14-refunds.md
15-notifications.md
16-background-jobs.md
17-consultation.md
18-prescriptions.md
19-medical-records.md
20-reviews.md
21-complaints.md
22-coupons.md
23-doctor-earnings.md
24-admin-panel.md
25-admin-permissions.md
26-reports.md
27-cms.md
28-api-documentation.md
29-security.md
30-testing.md
31-docker.md
32-cicd.md
33-deployment.md
34-monitoring.md
35-backup-recovery.md
36-production-checklist.md
```

---

# 125. Final Notes

This documentation is intentionally designed as a **production-level blueprint**, not just a CRUD application.

The most critical engineering areas are:

```text
1. Availability correctness
2. Double-booking prevention
3. Appointment state transitions
4. Payment verification
5. Refund idempotency
6. Role/resource authorization
7. Medical-data privacy
8. Admin auditability
9. Reliable background jobs
10. Database transactions
11. Testing critical workflows
12. Backup and recovery
```

Build the core appointment engine first, because almost every other module depends on it.

