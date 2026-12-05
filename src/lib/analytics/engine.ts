import { createClient } from '@/utils/supabase/server';
import { normalizeVector, getEmbeddingModel } from './embeddings';
import {
  fetchSessionVectors,
  getChromaClientKind,
  getVectorStoreTarget,
} from './chroma';
import {
  fetchSessionMessageRows,
  syncSessionIndex,
  type IndexableMessage,
} from './indexer';
import { buildGroupAnswerThemes } from './themes';
import {
  aggregatePerspectives,
  classifyPerspectives,
  type GroupStat,
  type PerspectiveAssignment,
} from './perspectives';
import { isSubstantiveText, type MessageRecord } from './records';
import {
  GROUP_COLORS,
  formatClock,
  makeGroupLabel,
  type ActivityPoint,
  type GroupSummary,
  type QuestionAnalytics,
  type SessionAnalytics,
} from './types';

const DEFAULT_SESSION_SECONDS = 600;
const ACTIVITY_BUCKETS = 8;
const UNASSIGNED_GROUP = 'unassigned';

interface SessionPoint {
  index: number;
  content: string;
  durationSeconds: number;
}

interface GroupLookupEntry {
  id: string;
  number: number | null;
  label: string;
  color: string;
  order: number;
}

function normalizePoints(rawPoints: unknown, timeLeft: number | null): SessionPoint[] {
  const fallbackDuration =
    (timeLeft && timeLeft > 0 ? timeLeft : DEFAULT_SESSION_SECONDS) || DEFAULT_SESSION_SECONDS;

  if (!Array.isArray(rawPoints) || rawPoints.length === 0) return [];

  const parsed = rawPoints
    .map((point: any, index: number) => {
      const content = typeof point?.content === 'string' ? point.content : '';
      const duration =
        typeof point?.duration === 'number' && point.duration > 0
          ? point.duration
          : Math.round(fallbackDuration / rawPoints.length);
      return { content, durationSeconds: duration, fallbackIndex: index };
    })
    .filter((point) => point.content.trim().length > 0);

  return parsed.map((point, index) => ({
    index,
    content: point.content,
    durationSeconds: point.durationSeconds,
  }));
}

function buildGroupLookup(
  groupRows: Array<{ id: string; number: number | null }>
): Map<string, GroupLookupEntry> {
  const lookup = new Map<string, GroupLookupEntry>();
  const sorted = [...groupRows].sort((a, b) => (a.number ?? 999) - (b.number ?? 999));

  sorted.forEach((row, index) => {
    lookup.set(row.id, {
      id: row.id,
      number: row.number ?? null,
      label: makeGroupLabel(row.number ?? null, row.id),
      color: GROUP_COLORS[index % GROUP_COLORS.length],
      order: index,
    });
  });

  return lookup;
}

function ensureGroup(
  lookup: Map<string, GroupLookupEntry>,
  groupIdRaw: string | null | undefined
): GroupLookupEntry {
  const groupId = groupIdRaw && groupIdRaw.length > 0 ? groupIdRaw : UNASSIGNED_GROUP;

  const existing = lookup.get(groupId);
  if (existing) return existing;

  const created: GroupLookupEntry = {
    id: groupId,
    number: null,
    label: groupId === UNASSIGNED_GROUP ? 'Unassigned' : makeGroupLabel(null, groupId),
    color:
      groupId === UNASSIGNED_GROUP
        ? '#94a3b8'
        : GROUP_COLORS[lookup.size % GROUP_COLORS.length],
    order: lookup.size,
  };
  lookup.set(groupId, created);
  return created;
}
interface TimelineInfo {
  points: SessionPoint[];
  starts: number[];
  sessionStartMs: number | null;
  totalSeconds: number;
}

function buildTimeline(
  points: SessionPoint[],
  hasLaunched: string | null | undefined
): TimelineInfo {
  const sessionStartMs = hasLaunched ? new Date(hasLaunched).getTime() : null;
  const starts: number[] = [];
  let cursor = sessionStartMs ?? 0;

  for (const point of points) {
    starts.push(cursor);
    cursor += point.durationSeconds * 1000;
  }

  const totalSeconds = points.reduce((sum, point) => sum + point.durationSeconds, 0);

  return {
    points,
    starts,
    sessionStartMs,
    totalSeconds: totalSeconds > 0 ? totalSeconds : DEFAULT_SESSION_SECONDS,
  };
}

function resolvePointIndex(
  row: Pick<IndexableMessage, 'current_point' | 'created_at'>,
  timeline: TimelineInfo
): number {
  const pointCount = timeline.points.length;
  if (pointCount === 0) return 0;

  const explicit = row.current_point;
  if (typeof explicit === 'number' && explicit >= 0 && explicit < pointCount) {
    return explicit;
  }

  if (timeline.sessionStartMs !== null) {
    const createdAt = new Date(row.created_at).getTime();
    if (Number.isFinite(createdAt)) {
      for (let i = pointCount - 1; i >= 0; i -= 1) {
        if (createdAt >= timeline.starts[i]) return i;
      }
    }
  }

  return 0;
}

function buildActivity(
  rows: IndexableMessage[],
  startAtMs: number | null,
  durationSeconds: number,
  cutoffMs: number
): ActivityPoint[] {
  if (rows.length === 0 && startAtMs === null) return [];

  const anchorStart =
    startAtMs ??
    (rows.length > 0 ? new Date(rows[0].created_at).getTime() : Date.now());
  const durationMs = Math.max(durationSeconds, 1) * 1000;
  const elapsedMs =
    cutoffMs === Number.POSITIVE_INFINITY
      ? durationMs
      : Math.min(durationMs, Math.max(0, cutoffMs - anchorStart));

  const bucketMs = durationMs / ACTIVITY_BUCKETS;
  const buckets: Array<{ messages: number; groups: Set<string> }> = Array.from(
    { length: ACTIVITY_BUCKETS },
    () => ({ messages: 0, groups: new Set<string>() })
  );

  for (const row of rows) {
    const createdAt = new Date(row.created_at).getTime();
    if (!Number.isFinite(createdAt)) continue;
    const offset = Math.min(Math.max(createdAt - anchorStart, 0), durationMs - 1);
    const bucket = Math.min(ACTIVITY_BUCKETS - 1, Math.floor(offset / bucketMs));
    buckets[bucket].messages += 1;
    buckets[bucket].groups.add(row.group_id ?? UNASSIGNED_GROUP);
  }

  return buckets
    .map((bucket, index) => {
      const offsetSeconds = Math.round((index / ACTIVITY_BUCKETS) * durationSeconds);
      return {
        offsetSeconds,
        label: formatClock(offsetSeconds),
        messages: bucket.messages,
        groups: bucket.groups.size,
      } satisfies ActivityPoint;
    })
    .filter((bucket) => bucket.offsetSeconds * 1000 <= elapsedMs || bucket.messages > 0);
}

function buildInsight(question: QuestionAnalytics, totalGroups: number): string | null {
  if (question.messages === 0) return null;

  const parts: string[] = [];
  const topTheme = question.themes[0];
  if (topTheme && topTheme.groupCount > 1) {
    parts.push(
      `${topTheme.groupCount}/${totalGroups} groups converge on “${topTheme.label}”.`
    );
  }

  const dominant = [...question.frameworks].sort((a, b) => b.count - a.count)[0];
  if (dominant && dominant.count > 0) {
    parts.push(
      `${dominant.label} is the dominant framing (${Math.round(dominant.share * 100)}% of ethical statements).`
    );
  }

  if (question.substantiveMessages > 0 && question.ethicsCoverage < 0.35) {
    parts.push(
      `Only ${Math.round(question.ethicsCoverage * 100)}% of substantive statements contain explicit ethical reasoning.`
    );
  }

  return parts.length > 0 ? parts.join(' ') : null;
}

function buildRecordsFromVectors(
  vectors: Awaited<ReturnType<typeof fetchSessionVectors>>,
  lookup: Map<string, GroupLookupEntry>,
  timeline: TimelineInfo
): MessageRecord[] {
  const records: MessageRecord[] = [];

  for (const vector of vectors) {
    if (!vector.embedding || vector.embedding.length === 0) continue;
    if (!isSubstantiveText(vector.document)) continue;

    const metadata = vector.metadata as Record<string, unknown>;
    const group = ensureGroup(lookup, (metadata.group_id as string) || '');

    records.push({
      id: (metadata.message_id as string) ?? vector.id.replace(/^msg_/, ''),
      text: vector.document,
      embedding: normalizeVector(vector.embedding),
      groupId: group.id,
      groupLabel: group.label,
      groupColor: group.color,
      username: (metadata.username as string) ?? 'Unknown',
      createdAt: (metadata.created_at as string) ?? new Date(0).toISOString(),
      point: resolvePointIndex(
        {
          current_point:
            typeof metadata.point === 'number' ? (metadata.point as number) : null,
          created_at: (metadata.created_at as string) ?? '',
        },
        timeline
      ),
    });
  }

  return records;
}

function summarizeGroup(group: GroupLookupEntry, rows: IndexableMessage[]): GroupSummary {
  const speakers = new Set<string>();
  let first: string | null = null;
  let last: string | null = null;

  for (const row of rows) {
    if (row.username) speakers.add(row.username);
    if (!first || row.created_at < first) first = row.created_at;
    if (!last || row.created_at > last) last = row.created_at;
  }

  return {
    id: group.id,
    label: group.label,
    color: group.color,
    number: group.number,
    messages: rows.length,
    speakers: [...speakers].sort(),
    firstActiveAt: first,
    lastActiveAt: last,
  };
}

export interface GetSessionAnalyticsOptions {
  /** ISO timestamp to cut the analysis off at (the time scrubber). */
  until?: string | null;
}

/**
 * Compute the full Discussion Monitor payload.
 *
 * Pipeline:
 *  1. Supabase is the source of truth for messages/groups/session metadata.
 *  2. New messages are embedded and upserted into Chroma (incrementally).
 *  3. Group Answers = semantic clustering of message vectors.
 *  4. Ethical Perspectives = Chroma k-NN against a curated anchor corpus.
 */
export async function getSessionAnalytics(
  sessionId: string,
  options: GetSessionAnalyticsOptions = {},
  injectedClient?: any
): Promise<SessionAnalytics> {
  const startedAt = Date.now();
  const supabase = injectedClient ?? (await createClient());

  const { data: sessionRow, error: sessionError } = await supabase
    .from('sessions')
    .select('*')
    .eq('id', sessionId)
    .single();

  if (sessionError || !sessionRow) {
    throw new Error(
      `Session ${sessionId} could not be loaded: ${sessionError?.message ?? 'not found'}`
    );
  }

  const [groupsResult, usersResult] = await Promise.all([
    supabase.from('groups').select('id, number').eq('session_id', sessionId),
    supabase.from('users').select('id, username').eq('session_id', sessionId),
  ]);

  const rows = await fetchSessionMessageRows(sessionId, supabase);

  const points = normalizePoints(
    (sessionRow as any).discussion_points,
    (sessionRow as any).time_left ?? null
  );
  const timeline = buildTimeline(points, (sessionRow as any).has_launched ?? null);

  const requestedUntilMs = options.until
    ? new Date(options.until).getTime()
    : Number.POSITIVE_INFINITY;
  const untilMs = Number.isFinite(requestedUntilMs)
    ? requestedUntilMs
    : Number.POSITIVE_INFINITY;

  const cutoffMs =
    untilMs !== Number.POSITIVE_INFINITY
      ? untilMs
      : timeline.sessionStartMs !== null
        ? Date.now()
        : Number.POSITIVE_INFINITY;

  const visibleRows = rows.filter((row) => {
    if (untilMs === Number.POSITIVE_INFINITY) return true;
    const createdAt = new Date(row.created_at).getTime();
    return !Number.isFinite(createdAt) || createdAt <= untilMs;
  });

  const groupLookup = buildGroupLookup(
    (groupsResult.data ?? []) as Array<{ id: string; number: number | null }>
  );

  const rowsByGroup = new Map<string, IndexableMessage[]>();
  for (const row of visibleRows) {
    const group = ensureGroup(groupLookup, row.group_id);
    const bucket = rowsByGroup.get(group.id);
    if (bucket) bucket.push(row);
    else rowsByGroup.set(group.id, [row]);
  }

  const allGroups = [...groupLookup.values()].sort((a, b) => a.order - b.order);
  const groups: GroupSummary[] = allGroups.map((group) =>
    summarizeGroup(group, rowsByGroup.get(group.id) ?? [])
  );


  const durations = { sync: 0, fetch: 0, themes: 0, perspectives: 0 };
  let warning: string | null = null;
  let vectorStore: SessionAnalytics['engine']['vectorStore'] = getChromaClientKind();
  let indexedMessages = 0;
  let indexableCount = 0;
  let records: MessageRecord[] = [];
  let assignments = new Map<string, PerspectiveAssignment>();

  try {
    const syncStart = Date.now();
    const sync = await syncSessionIndex(sessionId, rows);
    durations.sync = Date.now() - syncStart;

    const fetchStart = Date.now();
    const vectors = await fetchSessionVectors(sessionId, {
      withEmbeddings: true,
      substantiveOnly: true,
    });
    records = buildRecordsFromVectors(vectors, groupLookup, timeline);

    // Respect the time scrubber: only analyse messages visible at the cursor.
    if (untilMs !== Number.POSITIVE_INFINITY) {
      const visibleIds = new Set(visibleRows.map((row) => row.id));
      records = records.filter((record) => visibleIds.has(record.id));
    }
    durations.fetch = Date.now() - fetchStart;

    indexedMessages = sync.indexed;
    indexableCount = sync.total - sync.skipped;
  } catch (error) {
    vectorStore = 'unavailable';
    const message = error instanceof Error ? error.message : String(error);
    const hint = (error as { hint?: string }).hint;
    warning = hint ? `${message} ${hint}` : message;
  }

  if (records.length > 0) {
    try {
      const perspectiveStart = Date.now();
      assignments = await classifyPerspectives(records);
      durations.perspectives = Date.now() - perspectiveStart;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const hint = (error as { hint?: string }).hint;
      warning = warning ?? (hint ? `${message} ${hint}` : message);
    }
  }

  const questions: QuestionAnalytics[] = [];

  // Prepare per-question context first so the (LLM-backed) theme extraction can
  // run concurrently instead of stacking latency question by question.
  const contexts = points.map((point, index) => {
    const questionRows = visibleRows.filter(
      (row) => resolvePointIndex(row, timeline) === index
    );
    const questionRecords = records.filter((record) => record.point === index);
    const startAtMs = timeline.sessionStartMs !== null ? timeline.starts[index] : null;
    const started =
      (startAtMs !== null ? cutoffMs >= startAtMs : index === 0) ||
      questionRows.length > 0;

    return {
      index,
      point,
      questionRows,
      questionRecords,
      startAtMs,
      started,
    };
  });

  const themeStart = Date.now();
  const themeResults = await Promise.all(
    contexts.map((context) =>
      context.started && context.questionRecords.length > 0
        ? buildGroupAnswerThemes({
            questionContent: context.point.content,
            records: context.questionRecords,
            totalGroups: allGroups.length,
          })
        : Promise.resolve<QuestionAnalytics['themes']>([])
    )
  );
  durations.themes = Date.now() - themeStart;

  for (const context of contexts) {
    const { index, point, questionRows, questionRecords, startAtMs, started } = context;
    const startAt = startAtMs !== null ? new Date(startAtMs).toISOString() : null;
    const endAt =
      startAtMs !== null
        ? new Date(startAtMs + point.durationSeconds * 1000).toISOString()
        : null;

    const groupStats: GroupStat[] = allGroups.map((group) => {
      const groupRows = questionRows.filter(
        (row) =>
          (row.group_id && row.group_id.length > 0 ? row.group_id : UNASSIGNED_GROUP) ===
          group.id
      );
      return {
        id: group.id,
        label: group.label,
        color: group.color,
        messages: groupRows.length,
        speakers: [...new Set(groupRows.map((row) => row.username ?? 'Unknown'))],
      };
    });

    const perspective = aggregatePerspectives({
      records: questionRecords,
      assignments,
      groupStats,
      substantiveCount: questionRecords.length,
    });

    const activity = started
      ? buildActivity(questionRows, startAtMs, point.durationSeconds, cutoffMs)
      : [];

    const question: QuestionAnalytics = {
      index,
      content: point.content,
      startAt,
      endAt,
      started,
      messages: questionRows.length,
      substantiveMessages: questionRows.filter((row) => isSubstantiveText(row.content))
        .length,
      groups: new Set(
        questionRows.map((row) =>
          row.group_id && row.group_id.length > 0 ? row.group_id : UNASSIGNED_GROUP
        )
      ).size,
      students: new Set(questionRows.map((row) => row.username ?? 'Unknown')).size,
      themes: themeResults[index] ?? [],
      frameworks: perspective.frameworks,
      ethicsCoverage: perspective.coverage,
      groupProfiles: perspective.groupProfiles,
      activity,
      insight: null,
    };

    question.insight = buildInsight(question, allGroups.length);
    questions.push(question);
  }


  const currentQuestionIndex = (() => {
    if (points.length === 0) return 0;
    if (timeline.sessionStartMs === null) {
      const stored = (sessionRow as any).current_point;
      return Math.min(
        points.length - 1,
        Math.max(0, typeof stored === 'number' ? stored : 0)
      );
    }
    let index = 0;
    for (let i = 0; i < timeline.starts.length; i += 1) {
      if (cutoffMs >= timeline.starts[i]) index = i;
    }
    return index;
  })();

  const studentCount =
    usersResult.data && usersResult.data.length > 0
      ? usersResult.data.length
      : new Set(visibleRows.map((row) => row.username ?? 'Unknown')).size;

  return {
    sessionId,
    title: (sessionRow as any).title ?? 'Discussion',
    generatedAt: new Date().toISOString(),
    until: options.until ?? null,
    discussionStartedAt:
      timeline.sessionStartMs !== null
        ? new Date(timeline.sessionStartMs).toISOString()
        : null,
    currentQuestionIndex,
    totals: {
      messages: visibleRows.length,
      substantiveMessages: visibleRows.filter((row) => isSubstantiveText(row.content))
        .length,
      groups: allGroups.length,
      students: studentCount,
    },
    questions,
    groups,
    engine: {
      vectorStore,
      vectorStoreTarget: getVectorStoreTarget(),
      embeddingModel: getEmbeddingModel(),
      indexedMessages,
      pendingMessages: Math.max(0, indexableCount - indexedMessages),
      warning,
      durationsMs: { ...durations, total: Date.now() - startedAt },
    },
  };
}

