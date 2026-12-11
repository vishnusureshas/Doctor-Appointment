import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Readable } from 'stream';
import { env } from '../config/env';
import { AppError } from './errors';

let client: S3Client | null = null;

function getClient(): S3Client {
  if (!env.S3_BUCKET || !env.S3_REGION) {
    throw new AppError(
      503,
      'STORAGE_NOT_CONFIGURED',
      'Object storage is not configured',
    );
  }
  if (!client) {
    client = new S3Client({
      region: env.S3_REGION,
      ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT } : {}),
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      // Many S3-compatible providers (R2, B2, older MinIO) do not implement the
      // SDK's new default flexible checksums. Only send them when the operation
      // actually requires them.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
      ...(env.S3_ACCESS_KEY && env.S3_SECRET_KEY
        ? {
            credentials: {
              accessKeyId: env.S3_ACCESS_KEY,
              secretAccessKey: env.S3_SECRET_KEY,
            },
          }
        : {}),
    });
  }
  return client;
}

const encryption = () => {
  if (env.S3_SERVER_SIDE_ENCRYPTION === 'none') return {};
  return {
    ServerSideEncryption: env.S3_SERVER_SIDE_ENCRYPTION,
    ...(env.S3_KMS_KEY_ID ? { SSEKMSKeyId: env.S3_KMS_KEY_ID } : {}),
  };
};

export async function putS3Object(input: {
  fileKey: string;
  body: Buffer;
  contentType?: string;
}) {
  await getClient().send(
    new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: input.fileKey,
      Body: input.body,
      ContentType: input.contentType ?? 'application/octet-stream',
      ...encryption(),
    }),
  );
}

export async function getS3Object(fileKey: string) {
  try {
    const output = await getClient().send(
      new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: fileKey }),
    );
    if (!output.Body) return null;
    return {
      stream: output.Body as unknown as Readable,
      contentType: output.ContentType ?? 'application/octet-stream',
      sizeBytes: output.ContentLength,
    };
  } catch (e) {
    const err = e as { name?: string; $metadata?: { httpStatusCode?: number } };
    if (err.name === 'NoSuchKey' || err.$metadata?.httpStatusCode === 404) return null;
    throw e;
  }
}

export async function deleteS3Object(fileKey: string) {
  await getClient().send(
    new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: fileKey }),
  );
}

export async function signS3Object(fileKey: string, expiresInSeconds: number) {
  return getSignedUrl(
    getClient(),
    new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: fileKey }),
    { expiresIn: expiresInSeconds },
  );
}
