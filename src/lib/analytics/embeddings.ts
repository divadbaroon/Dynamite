import { createHash } from 'crypto';
import OpenAI from 'openai';

const DEFAULT_MODEL = 'text-embedding-3-small';
const EMBED_BATCH_SIZE = 96;
const MAX_INPUT_CHARS = 8000;

let openaiClient: OpenAI | null = null;

export function getEmbeddingModel(): string {
  return process.env.OPENAI_EMBEDDING_MODEL || DEFAULT_MODEL;
}

export function isEmbeddingConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY);
}

function getOpenAIClient(): OpenAI {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error(
      'OPENAI_API_KEY is not set — sentence embeddings are required for the Chroma analytics.'
    );
  }
  if (!openaiClient) {
    openaiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      maxRetries: 2,
      timeout: 30_000,
    });
  }
  return openaiClient;
}

/** Collapse whitespace and hard-truncate so embeddings stay inside model limits. */
export function prepareText(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  return cleaned.length > MAX_INPUT_CHARS ? cleaned.slice(0, MAX_INPUT_CHARS) : cleaned;
}

async function embedBatch(texts: string[]): Promise<number[][]> {
  const client = getOpenAIClient();
  const response = await client.embeddings.create({
    model: getEmbeddingModel(),
    input: texts,
    encoding_format: 'float',
  });

  // The API may return items out of order — restore input order.
  const ordered = new Array<number[]>(response.data.length);
  for (const item of response.data) {
    ordered[item.index] = item.embedding as number[];
  }
  return ordered;
}

/**
 * Embed a list of texts with the configured OpenAI embedding model.
 * Results are returned in the same order as the input.
 */
export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];

  const prepared = texts.map(prepareText);
  const results: number[][] = [];

  for (let start = 0; start < prepared.length; start += EMBED_BATCH_SIZE) {
    const batch = prepared.slice(start, start + EMBED_BATCH_SIZE);
    let attempt = 0;
    // A single retry keeps a transient rate-limit from blanking the dashboard.
    while (true) {
      try {
        const embeddings = await embedBatch(batch);
        results.push(...embeddings);
        break;
      } catch (error) {
        if (attempt >= 1) throw error;
        attempt += 1;
        await new Promise((resolve) => setTimeout(resolve, 750));
      }
    }
  }

  return results;
}

/** L2-normalise a vector in place-ish (returns a new array). */
export function normalizeVector(vector: number[]): number[] {
  let norm = 0;
  for (let i = 0; i < vector.length; i += 1) {
    norm += vector[i] * vector[i];
  }
  norm = Math.sqrt(norm);
  if (norm === 0) return [...vector];
  return vector.map((value) => value / norm);
}

/** Dot product — cosine similarity for pre-normalised vectors. */
export function dotProduct(a: number[], b: number[]): number {
  const length = Math.min(a.length, b.length);
  let total = 0;
  for (let i = 0; i < length; i += 1) {
    total += a[i] * b[i];
  }
  return total;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function hashText(value: string): string {
  return createHash('sha1').update(value).digest('hex').slice(0, 24);
}
