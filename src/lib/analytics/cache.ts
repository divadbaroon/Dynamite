import { kv } from '@vercel/kv';

interface MemoryEntry {
  value: unknown;
  expiresAt: number;
}

const memory = new Map<string, MemoryEntry>();

function readMemory<T>(key: string): T | null {
  const entry = memory.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    memory.delete(key);
    return null;
  }
  return entry.value as T;
}

function writeMemory(key: string, value: unknown, ttlSeconds: number) {
  memory.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  // Keep the fallback cache bounded on long-lived dev servers.
  if (memory.size > 200) {
    const oldest = memory.keys().next().value;
    if (oldest) memory.delete(oldest);
  }
}

/**
 * Tiny cache facade around Vercel KV with an in-process fallback.
 *
 * The dashboard polls frequently and LLM-derived labels are expensive, but a
 * missing KV configuration must never break analytics — hence the fallback.
 */
export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    const value = await kv.get<T>(key);
    if (value !== null && value !== undefined) return value;
  } catch {
    // KV not configured / temporarily unavailable — fall through.
  }
  return readMemory<T>(key);
}

export async function cacheSet<T>(key: string, value: T, ttlSeconds: number) {
  writeMemory(key, value, ttlSeconds);
  try {
    await kv.set(key, value, { ex: ttlSeconds });
  } catch {
    // Ignore — the in-process cache still works.
  }
}
