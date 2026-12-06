import { createReadStream, existsSync, statSync } from 'fs';
import { mkdir, unlink, writeFile } from 'fs/promises';
import path from 'path';
import type { Readable } from 'stream';
import { randomUUID } from 'crypto';
import { env } from '../config/env';
import { SIGNED_URL_TTL_MS, signFileUrl } from './signedUrl';
import { deleteS3Object, getS3Object, putS3Object, signS3Object } from './s3';

export interface StoredFile {
  fileKey: string;
  sizeBytes: number;
}

export interface PrivateFile {
  stream: Readable;
  contentType: string;
  sizeBytes?: number;
}

export const usesObjectStorage = () => env.STORAGE_DRIVER === 's3';

// Private storage adapter (guide §35.2): local disk for development, S3 for
// deployments. Only the opaque fileKey is persisted, never a public URL.
export async function savePrivateFile(input: {
  buffer: Buffer;
  originalName: string;
  folder: string;
  contentType?: string;
}): Promise<StoredFile> {
  const ext = path.extname(input.originalName).toLowerCase();
  const fileKey = path.posix.join(input.folder, `${randomUUID()}${ext}`);

  if (usesObjectStorage()) {
    await putS3Object({
      fileKey,
      body: input.buffer,
      contentType: input.contentType,
    });
    return { fileKey, sizeBytes: input.buffer.length };
  }

  const dest = path.join(env.UPLOAD_DIR, fileKey);
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, input.buffer);
  return { fileKey, sizeBytes: input.buffer.length };
}

export async function readPrivateFile(fileKey: string): Promise<PrivateFile | null> {
  if (usesObjectStorage()) return getS3Object(fileKey);

  const abs = resolveFileKey(fileKey);
  if (!existsSync(abs)) return null;
  return {
    stream: createReadStream(abs),
    contentType: 'application/octet-stream',
    sizeBytes: statSync(abs).size,
  };
}

export async function deletePrivateFile(fileKey: string): Promise<void> {
  if (usesObjectStorage()) {
    await deleteS3Object(fileKey);
    return;
  }
  const abs = resolveFileKey(fileKey);
  if (existsSync(abs)) await unlink(abs);
}

export async function createPrivateFileUrl(
  fileKey: string,
): Promise<{ url: string; expiresInMs: number }> {
  if (usesObjectStorage()) {
    const ttlMs = env.S3_SIGNED_URL_TTL_SECONDS * 1000;
    return {
      url: await signS3Object(fileKey, env.S3_SIGNED_URL_TTL_SECONDS),
      expiresInMs: ttlMs,
    };
  }
  return { url: signFileUrl(fileKey), expiresInMs: SIGNED_URL_TTL_MS };
}

export const resolveFileKey = (fileKey: string) => path.join(env.UPLOAD_DIR, fileKey);
