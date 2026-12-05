import { createClient } from '@/utils/supabase/server';
import { embedTexts, hashText, prepareText } from './embeddings';
import {
  MIN_SUBSTANTIVE_CHARS,
  getIndexedMessageHashes,
  upsertMessageVectors,
} from './chroma';

export interface IndexableMessage {
  id: string;
  content: string;
  username: string | null;
  group_id: string | null;
  current_point: number | null;
  created_at: string;
}

export interface SyncResult {
  total: number;
  indexed: number;
  upserted: number;
  skipped: number;
}

export function messageVectorId(messageId: string) {
  return `msg_${messageId}`;
}

/**
 * Fetch every message of a session straight from Supabase. The analytics engine
 * and the incremental indexer share this query so the dashboard always sees the
 * same message set.
 */
export async function fetchSessionMessageRows(
  sessionId: string,
  client?: any
): Promise<IndexableMessage[]> {
  const supabase = client ?? (await createClient());
  const { data, error } = await supabase
    .from('messages')
    .select('id, content, username, group_id, current_point, created_at')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(`Failed to load session messages: ${error.message}`);
  }

  return (data ?? []).map((row: any) => ({
    id: row.id as string,
    content: (row.content as string) ?? '',
    username: (row.username as string) ?? null,
    group_id: (row.group_id as string) ?? null,
    current_point:
      typeof row.current_point === 'number' ? (row.current_point as number) : null,
    created_at: row.created_at as string,
  }));
}

/**
 * Incrementally push any new/edited messages into Chroma.
 *
 * Only messages whose content hash is missing or changed are re-embedded, so
 * polling the dashboard stays cheap during a live session.
 */
export async function syncSessionIndex(
  sessionId: string,
  messages?: IndexableMessage[]
): Promise<SyncResult> {
  const rows = messages ?? (await fetchSessionMessageRows(sessionId));
  const existing = await getIndexedMessageHashes(sessionId);

  const nonEmpty = rows.filter((row) => prepareText(row.content ?? '').length > 0);
  const pending = nonEmpty.filter((row) => {
    const text = prepareText(row.content ?? '');
    const storedHash = existing.get(messageVectorId(row.id));
    return storedHash !== hashText(text);
  });

  let upserted = 0;

  if (pending.length > 0) {
    const embeddings = await embedTexts(pending.map((row) => prepareText(row.content)));

    const records = pending.map((row, index) => {
      const text = prepareText(row.content);
      return {
        id: messageVectorId(row.id),
        document: text,
        embedding: embeddings[index],
        metadata: {
          kind: 'message',
          session_id: sessionId,
          message_id: row.id,
          group_id: row.group_id ?? '',
          username: row.username ?? 'Unknown',
          point: typeof row.current_point === 'number' ? row.current_point : -1,
          created_at: row.created_at,
          chars: text.length,
          substantive: text.length >= MIN_SUBSTANTIVE_CHARS,
          content_hash: hashText(text),
        },
      };
    });

    await upsertMessageVectors(records);
    upserted = records.length;
  }

  return {
    total: rows.length,
    indexed: nonEmpty.length,
    upserted,
    skipped: rows.length - nonEmpty.length,
  };
}
