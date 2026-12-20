import { createHash } from 'crypto';
import { env } from '../../config/env';
import { cacheGet, cacheSet, cacheIncr } from '../../utils/cache';

export type EmbeddingTaskType = 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY';

export class AiUnavailableError extends Error {
  constructor(message = 'AI provider unavailable') {
    super(message);
    this.name = 'AiUnavailableError';
    Object.setPrototypeOf(this, AiUnavailableError.prototype);
  }
}

export class AiQuotaError extends AiUnavailableError {
  constructor(message = 'AI embedding quota reached') {
    super(message);
    this.name = 'AiQuotaError';
    Object.setPrototypeOf(this, AiQuotaError.prototype);
  }
}

export function isAiReady() {
  return env.AI_ENABLED && env.AI_PROVIDER === 'gemini' && Boolean(env.GEMINI_API_KEY);
}

let memoryDay = '';
let memoryCount = 0;

async function reserveBudget() {
  const day = new Date().toISOString().slice(0, 10);
  const redisCount = await cacheIncr(`ai:embeddings:${day}`, 2 * 24 * 60 * 60);
  if (redisCount !== null) {
    if (redisCount > env.AI_DAILY_EMBEDDING_LIMIT) throw new AiQuotaError();
    return;
  }

  if (day !== memoryDay) {
    memoryDay = day;
    memoryCount = 0;
  }
  if (memoryCount >= env.AI_DAILY_EMBEDDING_LIMIT) throw new AiQuotaError();
  memoryCount += 1;
}

async function callGemini(text: string, taskType: EmbeddingTaskType) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.AI_TIMEOUT_MS);
  timer.unref?.();

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      env.AI_EMBEDDING_MODEL,
    )}:embedContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: `models/${env.AI_EMBEDDING_MODEL}`,
        content: { parts: [{ text }] },
        taskType,
        outputDimensionality: env.AI_EMBEDDING_DIMENSIONS,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const error = new Error(`Gemini embedding request failed with ${response.status}`);
      (error as Error & { status?: number }).status = response.status;
      throw error;
    }

    const body = (await response.json()) as {
      embedding?: { values?: unknown };
      embeddings?: Array<{ values?: unknown }>;
    };
    const values = body.embedding?.values ?? body.embeddings?.[0]?.values;
    if (!Array.isArray(values) || !values.every((value) => typeof value === 'number')) {
      throw new Error('Gemini response did not contain an embedding');
    }
    if (values.length !== env.AI_EMBEDDING_DIMENSIONS) {
      throw new Error(
        `Gemini returned ${values.length} dimensions, expected ${env.AI_EMBEDDING_DIMENSIONS}`,
      );
    }
    return values as number[];
  } finally {
    clearTimeout(timer);
  }
}

async function callWithRetry(text: string, taskType: EmbeddingTaskType) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await callGemini(text, taskType);
    } catch (error) {
      lastError = error;
      const status = (error as { status?: number }).status;
      const retryable = status === undefined || status === 429 || status >= 500;
      if (attempt === 1 || !retryable) throw error;
      await new Promise((resolve) => setTimeout(resolve, 200 + Math.random() * 300));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Gemini embedding failed');
}

export async function embedText(text: string, taskType: EmbeddingTaskType) {
  if (!env.AI_ENABLED) throw new AiUnavailableError('AI search is disabled');
  if (env.AI_PROVIDER !== 'gemini') throw new AiUnavailableError('AI provider is not configured');
  if (!env.GEMINI_API_KEY) throw new AiUnavailableError('Gemini API key is missing');

  const value = text.trim();
  if (!value) throw new AiUnavailableError('Embedding text is empty');

  await reserveBudget();
  return callWithRetry(value, taskType);
}

export async function embedQuery(query: string) {
  const normalized = query.trim().slice(0, env.AI_MAX_QUERY_CHARS);
  if (!normalized) throw new AiUnavailableError('Search query is empty');

  const key = `ai:query:${createHash('sha256').update(normalized).digest('hex')}`;
  const cached = await cacheGet<number[]>(key);
  if (cached) return cached;

  const embedding = await embedText(normalized, 'RETRIEVAL_QUERY');
  await cacheSet(key, embedding, env.AI_QUERY_CACHE_TTL_SECONDS);
  return embedding;
}

export function embedDocument(text: string) {
  return embedText(text, 'RETRIEVAL_DOCUMENT');
}
