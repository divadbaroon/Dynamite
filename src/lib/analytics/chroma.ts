import {
  ChromaClient,
  CloudClient,
  type Collection,
  type Metadata,
  type Where,
} from 'chromadb';
import type { VectorStoreKind } from './types';

type Include = 'distances' | 'documents' | 'embeddings' | 'metadatas' | 'uris';


export const MESSAGES_COLLECTION = 'discussion_messages';
export const ANCHORS_COLLECTION = 'ethics_anchors';

/** Metadata pre-filter: anything shorter than this can never be an "answer". */
export const MIN_SUBSTANTIVE_CHARS = 15;

const PAGE_SIZE = 500;
const UPSERT_BATCH_SIZE = 100;

export class ChromaUnavailableError extends Error {
  hint: string;

  constructor(message: string, hint: string) {
    super(message);
    this.name = 'ChromaUnavailableError';
    this.hint = hint;
  }
}

const LOCAL_HINT =
  'Start a local Chroma server with `npm run chroma:up` (Docker) or `chroma run --path ./.chroma`. ' +
  'Set CHROMA_URL if it is not running on http://localhost:8000.';

const CLOUD_HINT =
  'Check CHROMA_API_KEY, CHROMA_TENANT and CHROMA_DATABASE in your Vercel project settings.';

let client: ChromaClient | null = null;
let clientKind: VectorStoreKind = 'chroma-server';
let collectionsPromise: Promise<{ messages: Collection; anchors: Collection }> | null = null;

function parseChromaUrl(rawUrl: string) {
  const url = new URL(rawUrl);
  const isHttps = url.protocol === 'https:';
  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : isHttps ? 443 : 8000,
    ssl: isHttps,
  };
}

export function isChromaConfigured(): boolean {
  if (process.env.CHROMA_API_KEY || process.env.CHROMA_URL) return true;
  // Local development falls back to http://localhost:8000.
  return process.env.NODE_ENV !== 'production';
}

export function getVectorStoreKind(): VectorStoreKind {
  return process.env.CHROMA_API_KEY ? 'chroma-cloud' : 'chroma-server';
}

/** Human-readable description of where vectors live (shown in the dashboard). */
export function getVectorStoreTarget(): string {
  if (process.env.CHROMA_API_KEY) {
    const database = process.env.CHROMA_DATABASE || 'default';
    return `Chroma Cloud · ${database}`;
  }
  return process.env.CHROMA_URL || 'http://localhost:8000';
}

export function getChromaClient(): ChromaClient {
  if (client) return client;

  if (process.env.CHROMA_API_KEY) {
    clientKind = 'chroma-cloud';
    client = new CloudClient({
      apiKey: process.env.CHROMA_API_KEY,
      tenant: process.env.CHROMA_TENANT,
      database: process.env.CHROMA_DATABASE,
      fetchOptions: { cache: 'no-store' },
    });
    return client;
  }

  clientKind = 'chroma-server';
  const { host, port, ssl } = parseChromaUrl(
    process.env.CHROMA_URL || 'http://localhost:8000'
  );
  client = new ChromaClient({
    host,
    port,
    ssl,
    fetchOptions: { cache: 'no-store' },
  });
  return client;
}

export function describeChromaError(error: unknown): ChromaUnavailableError {
  if (error instanceof ChromaUnavailableError) return error;

  const message = error instanceof Error ? error.message : String(error);
  const kind = getVectorStoreKind();
  return new ChromaUnavailableError(
    message,
    kind === 'chroma-cloud' ? CLOUD_HINT : LOCAL_HINT
  );
}

async function withChromaErrors<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw describeChromaError(error);
  }
}

async function openCollections() {
  if (!isChromaConfigured()) {
    throw new ChromaUnavailableError(
      'Chroma is not configured.',
      'Add CHROMA_URL for local development or CHROMA_API_KEY + CHROMA_TENANT + CHROMA_DATABASE for Vercel (Chroma Cloud).'
    );
  }

  const chroma = getChromaClient();

  // Preflight so connection problems surface with an actionable message.
  await withChromaErrors(async () => {
    await Promise.race([
      chroma.heartbeat(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Chroma heartbeat timed out after 5s')), 5000)
      ),
    ]);
  });

  const [messages, anchors] = await withChromaErrors(() =>
    Promise.all([
      chroma.getOrCreateCollection({
        name: MESSAGES_COLLECTION,
        embeddingFunction: null,
        // Cosine is the correct space for OpenAI text embeddings.
        configuration: { hnsw: { space: 'cosine' } },
        metadata: { purpose: 'discussion-monitor-messages' },
      }),
      chroma.getOrCreateCollection({
        name: ANCHORS_COLLECTION,
        embeddingFunction: null,
        configuration: { hnsw: { space: 'cosine' } },
        metadata: { purpose: 'ethical-framework-anchors' },
      }),
    ])
  );

  return { messages, anchors };
}

/** Cached collection handles (one heartbeat per server instance). */
export async function getCollections() {
  if (!collectionsPromise) {
    collectionsPromise = openCollections().catch((error) => {
      // Allow a later request to retry after a transient outage.
      collectionsPromise = null;
      throw describeChromaError(error);
    });
  }
  return collectionsPromise;
}

export interface StoredMessage {
  id: string;
  document: string;
  metadata: Metadata;
  embedding: number[] | null;
}

/**
 * Read every message vector for a session. When `substantiveOnly` is set the
 * server-side metadata filter (`chars >= 15`) does the heavy lifting before
 * embeddings leave Chroma.
 */
export async function fetchSessionVectors(
  sessionId: string,
  options: { withEmbeddings?: boolean; substantiveOnly?: boolean } = {}
): Promise<StoredMessage[]> {
  const { messages } = await getCollections();

  const include: Include[] = ['metadatas', 'documents'];
  if (options.withEmbeddings) include.push('embeddings');

  const where = (
    options.substantiveOnly
      ? {
          $and: [
            { session_id: sessionId },
            { chars: { $gte: MIN_SUBSTANTIVE_CHARS } },
          ],
        }
      : { session_id: sessionId }
  ) as Where;

  const records: StoredMessage[] = [];
  let offset = 0;

  while (true) {
    const page = await withChromaErrors(() =>
      messages.get({
        where,
        limit: PAGE_SIZE,
        offset,
        include,
      })
    );

    for (let i = 0; i < page.ids.length; i += 1) {
      records.push({
        id: page.ids[i],
        document: page.documents[i] ?? '',
        metadata: (page.metadatas[i] ?? {}) as Metadata,
        embedding: page.embeddings?.[i] ?? null,
      });
    }

    if (page.ids.length < PAGE_SIZE) break;
    offset += page.ids.length;
  }

  return records;
}

/** id -> content hash for every already indexed message of a session. */
export async function getIndexedMessageHashes(sessionId: string) {
  const { messages } = await getCollections();
  const hashes = new Map<string, string>();
  let offset = 0;

  while (true) {
    const page = await withChromaErrors(() =>
      messages.get({
        where: { session_id: sessionId },
        limit: PAGE_SIZE,
        offset,
        include: ['metadatas'],
      })
    );

    for (let i = 0; i < page.ids.length; i += 1) {
      const metadata = (page.metadatas[i] ?? {}) as Metadata;
      hashes.set(page.ids[i], String(metadata.content_hash ?? ''));
    }

    if (page.ids.length < PAGE_SIZE) break;
    offset += page.ids.length;
  }

  return hashes;
}

export interface MessageVectorRecord {
  id: string;
  document: string;
  embedding: number[];
  metadata: Metadata;
}

export async function upsertMessageVectors(records: MessageVectorRecord[]) {
  if (records.length === 0) return;
  const { messages } = await getCollections();

  for (let start = 0; start < records.length; start += UPSERT_BATCH_SIZE) {
    const batch = records.slice(start, start + UPSERT_BATCH_SIZE);
    await withChromaErrors(() =>
      messages.upsert({
        ids: batch.map((record) => record.id),
        documents: batch.map((record) => record.document),
        embeddings: batch.map((record) => record.embedding),
        metadatas: batch.map((record) => record.metadata),
      })
    );
  }
}

/** Nearest ethical-framework anchors for a batch of query vectors. */
export async function queryAnchors(
  embeddings: number[][],
  nResults = 2
): Promise<Array<Array<{ framework: string; similarity: number }>>> {
  const { anchors } = await getCollections();
  const results: Array<Array<{ framework: string; similarity: number }>> = [];

  const QUERY_BATCH_SIZE = 64;
  for (let start = 0; start < embeddings.length; start += QUERY_BATCH_SIZE) {
    const batch = embeddings.slice(start, start + QUERY_BATCH_SIZE);
    const response = await withChromaErrors(() =>
      anchors.query({
        queryEmbeddings: batch,
        nResults,
        include: ['metadatas', 'distances'],
      })
    );

    for (let row = 0; row < batch.length; row += 1) {
      const ids = response.ids[row] ?? [];
      const distances = response.distances[row] ?? [];
      const metadatas = response.metadatas[row] ?? [];

      results.push(
        ids.map((_, position) => {
          const metadata = (metadatas[position] ?? {}) as Metadata;
          const distance = distances[position];
          return {
            framework: String(metadata.framework ?? ''),
            // Chroma cosine distance = 1 - cosine similarity
            similarity: distance == null ? 0 : 1 - distance,
          };
        })
      );
    }
  }

  return results;
}

/** Replace all anchors with the supplied corpus (called once per instance). */
export async function upsertAnchors(
  anchors: Array<{ id: string; framework: string; text: string; embedding: number[] }>,
  version: string
) {
  const { anchors: collection } = await getCollections();

  for (let start = 0; start < anchors.length; start += UPSERT_BATCH_SIZE) {
    const batch = anchors.slice(start, start + UPSERT_BATCH_SIZE);
    await withChromaErrors(() =>
      collection.upsert({
        ids: batch.map((anchor) => anchor.id),
        documents: batch.map((anchor) => anchor.text),
        embeddings: batch.map((anchor) => anchor.embedding),
        metadatas: batch.map((anchor) => ({
          kind: 'anchor',
          framework: anchor.framework,
          version,
        })),
      })
    );
  }
}

export function getChromaClientKind(): VectorStoreKind {
  return clientKind;
}


