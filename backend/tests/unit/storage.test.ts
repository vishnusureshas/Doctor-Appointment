import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Readable } from 'stream';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { env } from '../../src/config/env';
import {
  createPrivateFileUrl,
  deletePrivateFile,
  readPrivateFile,
  savePrivateFile,
} from '../../src/utils/storage';

vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: vi.fn(async () => 'https://bucket.example/signed-object'),
}));

const s3Mock = mockClient(S3Client);
const original = {
  driver: env.STORAGE_DRIVER,
  bucket: env.S3_BUCKET,
  region: env.S3_REGION,
  accessKey: env.S3_ACCESS_KEY,
  secretKey: env.S3_SECRET_KEY,
  endpoint: env.S3_ENDPOINT,
  pathStyle: env.S3_FORCE_PATH_STYLE,
  sse: env.S3_SERVER_SIDE_ENCRYPTION,
  kms: env.S3_KMS_KEY_ID,
  ttl: env.S3_SIGNED_URL_TTL_SECONDS,
};

beforeEach(() => {
  env.STORAGE_DRIVER = 's3';
  env.S3_BUCKET = 'test-bucket';
  env.S3_REGION = 'us-east-1';
  env.S3_ACCESS_KEY = 'test-access';
  env.S3_SECRET_KEY = 'test-secret';
  env.S3_ENDPOINT = '';
  env.S3_FORCE_PATH_STYLE = false;
  env.S3_SERVER_SIDE_ENCRYPTION = 'AES256';
  env.S3_KMS_KEY_ID = '';
  env.S3_SIGNED_URL_TTL_SECONDS = 300;
  s3Mock.reset();
});

afterEach(() => {
  env.STORAGE_DRIVER = original.driver;
  env.S3_BUCKET = original.bucket;
  env.S3_REGION = original.region;
  env.S3_ACCESS_KEY = original.accessKey;
  env.S3_SECRET_KEY = original.secretKey;
  env.S3_ENDPOINT = original.endpoint;
  env.S3_FORCE_PATH_STYLE = original.pathStyle;
  env.S3_SERVER_SIDE_ENCRYPTION = original.sse;
  env.S3_KMS_KEY_ID = original.kms;
  env.S3_SIGNED_URL_TTL_SECONDS = original.ttl;
});

describe('S3 private storage adapter (35.2)', () => {
  it('uploads objects privately with content type and encryption', async () => {
    s3Mock.on(PutObjectCommand).resolves({});

    const stored = await savePrivateFile({
      buffer: Buffer.from('%PDF-1.4'),
      originalName: 'certificate.pdf',
      contentType: 'application/pdf',
      folder: 'doctors/doctor-1',
    });

    expect(stored.fileKey).toMatch(/^doctors\/doctor-1\/[a-f0-9-]+\.pdf$/);
    expect(stored.sizeBytes).toBe(8);

    const call = s3Mock.commandCalls(PutObjectCommand)[0];
    expect(call.args[0].input).toMatchObject({
      Bucket: 'test-bucket',
      Key: stored.fileKey,
      ContentType: 'application/pdf',
      ServerSideEncryption: 'AES256',
    });
  });

  it('reads objects back as a stream', async () => {
    const body = Readable.from([Buffer.from('private')]);
    s3Mock.on(GetObjectCommand).resolves({
      Body: body as never,
      ContentType: 'text/plain',
      ContentLength: 7,
    });

    const file = await readPrivateFile('records/patient-1/report.txt');
    expect(file?.contentType).toBe('text/plain');
    expect(file?.sizeBytes).toBe(7);

    const chunks: Buffer[] = [];
    for await (const chunk of file!.stream) chunks.push(Buffer.from(chunk));
    expect(Buffer.concat(chunks).toString()).toBe('private');
  });

  it('returns null when the object does not exist', async () => {
    s3Mock.on(GetObjectCommand).rejects({ name: 'NoSuchKey' });
    await expect(readPrivateFile('records/patient-1/missing.pdf')).resolves.toBeNull();
  });

  it('returns a short-lived signed URL for object storage', async () => {
    const result = await createPrivateFileUrl('records/patient-1/report.pdf');
    expect(result.url).toBe('https://bucket.example/signed-object');
    expect(result.expiresInMs).toBe(300_000);
  });

  it('deletes objects through the storage adapter', async () => {
    s3Mock.on(DeleteObjectCommand).resolves({});
    await deletePrivateFile('records/patient-1/report.pdf');
    expect(s3Mock.commandCalls(DeleteObjectCommand)).toHaveLength(1);
  });
});
