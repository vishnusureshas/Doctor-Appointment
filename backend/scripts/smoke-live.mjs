import 'dotenv/config';
import nodemailer from 'nodemailer';
import { Redis } from 'ioredis';
import { HeadBucketCommand, S3Client } from '@aws-sdk/client-s3';

const baseUrl = process.env.SMOKE_BASE_URL?.replace(/\/$/, '');
if (!baseUrl) {
  console.error('SMOKE_BASE_URL is required, for example https://api.example.com');
  process.exit(1);
}

const results = [];
let failed = false;

async function check(name, fn, required = true) {
  try {
    const detail = await fn();
    results.push({ name, status: 'PASS', detail });
  } catch (error) {
    results.push({ name, status: required ? 'FAIL' : 'SKIP', detail: error.message });
    if (required) failed = true;
  }
}

const basic = (id, secret) =>
  `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`;

await check('health/ready', async () => {
  const response = await fetch(`${baseUrl}/health/ready`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = await response.json();
  if (body.status !== 'ready') throw new Error(JSON.stringify(body));
  return body;
});

if (process.env.SMOKE_EMAIL && process.env.SMOKE_PASSWORD) {
  await check('auth/login', async () => {
    const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: process.env.SMOKE_EMAIL,
        password: process.env.SMOKE_PASSWORD,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body?.data?.accessToken) {
      throw new Error(`HTTP ${response.status}: ${body?.message ?? 'login failed'}`);
    }
    return { role: body.data.user?.role };
  });
}

if (process.env.PAYMENT_KEY_ID && process.env.PAYMENT_KEY_SECRET) {
  await check('razorpay', async () => {
    const response = await fetch(`${process.env.RAZORPAY_API_BASE ?? 'https://api.razorpay.com/v1'}/orders?count=1`, {
      headers: {
        Authorization: basic(process.env.PAYMENT_KEY_ID, process.env.PAYMENT_KEY_SECRET),
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return 'credentials accepted';
  });
}

if (
  process.env.PAYOUT_PROVIDER === 'razorpayx' &&
  process.env.PAYOUT_KEY_ID &&
  process.env.PAYOUT_KEY_SECRET
) {
  await check('razorpayx payouts', async () => {
    const response = await fetch(`${process.env.PAYOUT_API_BASE ?? 'https://api.razorpay.com/v1'}/payouts?count=1`, {
      headers: {
        Authorization: basic(process.env.PAYOUT_KEY_ID, process.env.PAYOUT_KEY_SECRET),
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return 'credentials accepted';
  });
}

if (
  process.env.STORAGE_DRIVER === 's3' &&
  process.env.S3_BUCKET &&
  process.env.S3_ACCESS_KEY &&
  process.env.S3_SECRET_KEY
) {
  await check('s3 bucket', async () => {
    const client = new S3Client({
      region: process.env.S3_REGION || undefined,
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY,
        secretAccessKey: process.env.S3_SECRET_KEY,
      },
    });
    await client.send(new HeadBucketCommand({ Bucket: process.env.S3_BUCKET }));
    return process.env.S3_BUCKET;
  });
}

if (process.env.SMTP_URL) {
  await check('smtp', async () => {
    const transport = nodemailer.createTransport(process.env.SMTP_URL);
    await transport.verify();
    return 'connection verified';
  });
}

if (process.env.REDIS_URL) {
  await check('redis', async () => {
    const client = new Redis(process.env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 5_000,
    });
    try {
      await client.connect();
      const pong = await client.ping();
      if (pong !== 'PONG') throw new Error(`unexpected ping response: ${pong}`);
      return 'PONG';
    } finally {
      client.disconnect();
    }
  });
}

for (const result of results) {
  console.log(`${result.status.padEnd(4)} ${result.name}: ${JSON.stringify(result.detail)}`);
}

if (failed) process.exit(1);
