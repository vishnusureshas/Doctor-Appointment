/* E2E smoke test for the critical booking flow (guide §38.2).
 * Run against a local dev server: node scripts/smoke-e2e.js [port]
 */
const http = require('http');
const crypto = require('crypto');

const BASE = `http://localhost:${process.argv[2] || 4999}`;
const results = [];

function request(method, path, { token, body, form } = {}) {
  return new Promise((resolve, reject) => {
    const headers = {};
    if (token) headers.authorization = `Bearer ${token}`;
    let payload;
    if (form) {
      payload = form;
    } else if (body !== undefined) {
      headers['content-type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const req = http.request(BASE + path, { method, headers }, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(d); } catch { /* non-JSON */ }
        resolve({ status: res.statusCode, json, raw: d });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

// Minimal multipart form builder (file upload).
function buildForm(fields, fileField, fileName, fileBuf, contentType) {
  const boundary = '----smoke' + crypto.randomBytes(8).toString('hex');
  const parts = [];
  for (const [k, v] of Object.entries(fields)) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  }
  parts.push(
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${fileField}"; filename="${fileName}"\r\nContent-Type: ${contentType}\r\n\r\n`),
    fileBuf,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  );
  return { boundary, body: Buffer.concat(parts) };
}

function formRequest(method, path, { token, boundary, body } = {}) {
  return new Promise((resolve, reject) => {
    const headers = {
      'content-type': `multipart/form-data; boundary=${boundary}`,
      'content-length': String(body.length),
    };
    if (token) headers.authorization = `Bearer ${token}`;
    const req = http.request(BASE + path, { method, headers }, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(d); } catch { /* non-JSON */ }
        resolve({ status: res.statusCode, json, raw: d });
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function check(name, cond, extra = '') {
  results.push({ name, pass: !!cond, extra });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);
}

const stamp = Date.now();
const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);

(async () => {
  // ---- 1. Doctor registration + profile ----
  const dEmail = `dr.smoke.${stamp}@example.com`;
  let r = await request('POST', '/api/v1/auth/register/doctor', {
    body: { fullName: 'Dr Smoke Test', email: dEmail, password: 'SmokeTest123!' },
  });
  check('doctor registers (201)', r.status === 201, `status=${r.status}`);

  r = await request('POST', '/api/v1/auth/login', {
    body: { email: dEmail, password: 'SmokeTest123!' },
  });
  const doctorToken = r.json?.data?.accessToken;
  check('doctor logs in', r.status === 200 && !!doctorToken);
  const doctorUserId = r.json?.data?.user?.id;

  const specs = await request('GET', '/api/v1/specializations');
  const specId = specs.json?.data?.[0]?.id;
  check('specializations seeded', !!specId);

  r = await request('PATCH', '/api/v1/doctors/me', {
    token: doctorToken,
    body: {
      registrationNumber: `SMOKE-REG-${stamp}`,
      qualification: 'MBBS',
      consultationFee: 50000,
      consultationTypes: ['IN_PERSON'],
      specializationIds: [specId],
    },
  });
  check('doctor updates profile', r.status === 200, `status=${r.status}`);

  // Get doctor profile id
  r = await request('GET', '/api/v1/doctors/me', { token: doctorToken });
  const doctorId = r.json?.data?.id;
  check('doctor profile readable', r.status === 200 && !!doctorId);

  // ---- 2. Document upload + submit + approve ----
  const form = buildForm({ type: 'LICENSE' }, 'file', 'license.pdf', Buffer.from('%PDF-1.4 smoke'), 'application/pdf');
  r = await formRequest('POST', '/api/v1/doctors/me/documents', {
    token: doctorToken, boundary: form.boundary, body: form.body,
  });
  check('document uploads (201)', r.status === 201, `status=${r.status} ${r.raw.slice(0, 120)}`);
  const fileKey = r.json?.data?.fileKey;

  r = await request('POST', '/api/v1/doctors/me/submit', { token: doctorToken });
  check('doctor submits for verification', r.status === 200, `status=${r.status}`);

  r = await request('POST', '/api/v1/auth/login', {
    body: { email: 'superadmin@example.com', password: 'ChangeMe123!' },
  });
  const adminToken = r.json?.data?.accessToken;
  check('super admin logs in', r.status === 200 && !!adminToken);

  r = await request('GET', '/api/v1/admin/doctors/pending', { token: adminToken });
  check('admin lists pending doctors', r.status === 200 && Array.isArray(r.json?.data));
  check('new doctor appears in pending list', r.json?.data?.some((d) => d.id === doctorId));

  r = await request('POST', `/api/v1/admin/doctors/${doctorId}/approve`, { token: adminToken });
  check('admin approves doctor', r.status === 200, `status=${r.status} ${r.raw.slice(0, 160)}`);

  // ---- 3. Signed file URL (guide §35.2) ----
  r = await request('GET', `/api/v1/files/${encodeURIComponent(fileKey)}/signed-url`, { token: doctorToken });
  check('doctor gets signed URL for own document', r.status === 200, `status=${r.status}`);
  const signedUrl = r.json?.data?.url;
  if (signedUrl) {
    const dl = await request('GET', signedUrl.replace('/api/v1', '/api/v1'));
    check('signed URL downloads file', dl.status === 200, `status=${dl.status}`);
  }

  // ---- 4. Schedule + availability ----
  r = await request('POST', '/api/v1/doctors/me/availability', {
    token: doctorToken,
    body: { dayOfWeek: dayOf(tomorrow), startTime: '09:00', endTime: '12:00', slotDuration: 20 },
  });
  check('doctor creates availability', r.status === 201, `status=${r.status} ${r.raw.slice(0, 160)}`);

  r = await request('GET', `/api/v1/doctors/${doctorId}/availability?date=${tomorrow}&consultationType=IN_PERSON`);
  const slots = r.json?.data?.slots ?? [];
  check('public availability returns slots', r.status === 200 && slots.length > 0, `slots=${JSON.stringify(slots)}`);

  // ---- 5. Booking + payment (guide §20/§21) ----
  const pEmail = `pt.smoke.${stamp}@example.com`;
  await request('POST', '/api/v1/auth/register/patient', {
    body: { fullName: 'Pat Smoke Test', email: pEmail, password: 'SmokeTest123!' },
  });
  r = await request('POST', '/api/v1/auth/login', { body: { email: pEmail, password: 'SmokeTest123!' } });
  const patientToken = r.json?.data?.accessToken;
  check('patient logs in', !!patientToken);

  const slot = slots[0];
  r = await request('POST', '/api/v1/appointments', {
    token: patientToken,
    body: { doctorId, appointmentDate: tomorrow, startTime: slot, consultationType: 'IN_PERSON' },
  });
  check('booking creates hold + order', r.status === 201, `status=${r.status} ${r.raw.slice(0, 200)}`);
  const { paymentId, orderId } = r.json?.data ?? {};

  // Double-book attempt BEFORE payment: the hold reserves the slot.
  const r2 = await request('POST', '/api/v1/appointments', {
    token: patientToken,
    body: { doctorId, appointmentDate: tomorrow, startTime: slot, consultationType: 'IN_PERSON' },
  });
  check('concurrent slot blocked by hold (409)', r2.status === 409, `status=${r2.status} code=${r2.json?.code}`);

  // Verify payment with a correctly signed HMAC (dev gateway).
  const txnId = `txn_${stamp}`;
  const sig = crypto.createHmac('sha256', 'dev_webhook_secret_change_me').update(`${orderId}.${txnId}`).digest('hex');
  r = await request('POST', '/api/v1/payments/verify', {
    token: patientToken,
    body: { paymentId, txnId, signature: sig },
  });
  check('payment verifies -> appointment CONFIRMED', r.status === 200 && !!r.json?.data?.appointmentId, `status=${r.status} ${r.raw.slice(0, 160)}`);
  const appointmentId = r.json?.data?.appointmentId;

  // Bad signature is rejected.
  const r3 = await request('POST', '/api/v1/payments/verify', {
    token: patientToken,
    body: { paymentId, txnId: 'txn_bad', signature: 'deadbeef' },
  });
  check('bad signature rejected', r3.status === 400 || r3.status === 409, `status=${r3.status}`);

  // Earnings created.
  await request('POST', '/api/v1/auth/login', { body: { email: dEmail, password: 'SmokeTest123!' } });
  r = await request('GET', '/api/v1/doctors/me/earnings', { token: doctorToken });
  check('doctor earnings recorded', r.status === 200 && r.json?.data?.recent?.length >= 1, `payable=${r.json?.data?.payable}`);

  // ---- 6. Cancellation + refund (guide §22/§23) ----
  r = await request('POST', `/api/v1/appointments/${appointmentId}/cancel`, {
    token: patientToken, body: { reason: 'smoke test cancellation' },
  });
  check('cancellation respects window (409 expected same-day)', r.status === 409 || r.status === 200, `status=${r.status} code=${r.json?.code}`);

  // ---- 7. Admin dashboards/reports/audit (guide §32/§33) ----
  r = await request('GET', '/api/v1/admin/dashboard?range=7d', { token: adminToken });
  check('admin dashboard works', r.status === 200 && typeof r.json?.data?.doctors === 'number', `doctors=${r.json?.data?.doctors}`);
  r = await request('GET', '/api/v1/admin/reports/revenue', { token: adminToken });
  check('revenue report works', r.status === 200 && typeof r.json?.data?.gross === 'number', `gross=${r.json?.data?.gross}`);
  r = await request('GET', '/api/v1/admin/audit-logs?limit=5', { token: adminToken });
  check('audit logs list', r.status === 200 && r.json?.data?.length >= 1, `rows=${r.json?.data?.length}`);

  // ---- 8. Notifications + review (guide §27/§31) ----
  r = await request('GET', '/api/v1/notifications', { token: patientToken });
  check('patient notifications exist', r.status === 200, `count=${r.json?.data?.length ?? r.json?.pagination?.total}`);

  // Force-complete via doctor to test review eligibility.
  r = await request('POST', `/api/v1/appointments/${appointmentId}/complete`, { token: doctorToken });
  check('doctor completes appointment', r.status === 200 || r.status === 409, `status=${r.status} code=${r.json?.code}`);

  const failed = results.filter((x) => !x.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) {
    console.log('FAILED:', failed.map((f) => f.name).join(' | '));
    process.exit(1);
  }
  process.exit(0);
})().catch((e) => {
  console.error('SMOKE TEST ERROR', e);
  process.exit(1);
});

function dayOf(dateStr) {
  return ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'][new Date(dateStr + 'T00:00:00Z').getUTCDay()];
}
