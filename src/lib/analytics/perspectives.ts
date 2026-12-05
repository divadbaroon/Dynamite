import { embedTexts, prepareText } from './embeddings';
import { queryAnchors, upsertAnchors } from './chroma';
import {
  ETHICS_ANCHOR_CORPUS,
  ETHICS_ANCHOR_VERSION,
  buildAnchorRecords,
} from './ethics-anchors';
import type { MessageRecord } from './records';
import {
  ETHICAL_FRAMEWORKS,
  FRAMEWORK_BY_KEY,
  type AnalyticsEvidence,
  type FrameworkBreakdown,
  type FrameworkKey,
  type GroupEthicsProfile,
} from './types';

/**
 * Minimum cosine similarity between a statement and its closest anchor.
 * Values below this are treated as "no identifiable ethical framing" rather
 * than being forced into a framework.
 */
const DEFAULT_MIN_SCORE = 0.3;

/**
 * Required distance between the best and second-best framework. This removes
 * near-ties where a statement is genuinely ambiguous.
 */
const DEFAULT_MIN_MARGIN = 0.012;

function minScore(): number {
  const raw = Number(process.env.CHROMA_ETHICS_MIN_SCORE);
  return Number.isFinite(raw) && raw > 0 && raw < 1 ? raw : DEFAULT_MIN_SCORE;
}

function minMargin(): number {
  const raw = Number(process.env.CHROMA_ETHICS_MIN_MARGIN);
  return Number.isFinite(raw) && raw >= 0 && raw < 1 ? raw : DEFAULT_MIN_MARGIN;
}

let anchorsReady: Promise<void> | null = null;

/**
 * Embed the framework anchor corpus and store it in Chroma. Runs once per
 * server instance; upserts are idempotent so restarts are cheap.
 */
export async function ensureEthicsAnchors(): Promise<void> {
  if (!anchorsReady) {
    anchorsReady = (async () => {
      const records = buildAnchorRecords();
      const embeddings = await embedTexts(
        records.map((record) => prepareText(record.text))
      );
      await upsertAnchors(
        records.map((record, index) => ({
          ...record,
          embedding: embeddings[index],
        })),
        ETHICS_ANCHOR_VERSION
      );
      console.info(
        `[analytics] Seeded ${ETHICS_ANCHOR_CORPUS.length} ethical anchors into Chroma (${ETHICS_ANCHOR_VERSION})`
      );
    })().catch((error) => {
      anchorsReady = null;
      throw error;
    });
  }
  return anchorsReady;
}

export interface PerspectiveAssignment {
  framework: FrameworkKey;
  score: number;
}

/**
 * Classify statements into ethical frameworks with a Chroma k-NN query against
 * the anchor collection. Returns assignments keyed by message id.
 */
export async function classifyPerspectives(
  records: MessageRecord[]
): Promise<Map<string, PerspectiveAssignment>> {
  const assignments = new Map<string, PerspectiveAssignment>();
  if (records.length === 0) return assignments;

  await ensureEthicsAnchors();

  const matches = await queryAnchors(
    records.map((record) => record.embedding),
    2
  );

  const threshold = minScore();
  const margin = minMargin();

  records.forEach((record, index) => {
    const candidates = (matches[index] ?? []).filter(
      (candidate) => candidate.framework in FRAMEWORK_BY_KEY
    );
    if (candidates.length === 0) return;

    const best = candidates[0];
    const second = candidates[1];

    if (best.similarity < threshold) return;
    if (second && best.similarity - second.similarity < margin) return;

    assignments.set(record.id, {
      framework: best.framework as FrameworkKey,
      score: best.similarity,
    });
  });

  return assignments;
}

function evidenceFrom(record: MessageRecord, score: number): AnalyticsEvidence {
  return {
    messageId: record.id,
    text: record.text,
    username: record.username,
    groupId: record.groupId,
    groupLabel: record.groupLabel,
    createdAt: record.createdAt,
    score: Number(score.toFixed(3)),
  };
}

export interface GroupStat {
  id: string;
  label: string;
  color: string;
  messages: number;
  speakers: string[];
}

export interface PerspectiveAnalysis {
  frameworks: FrameworkBreakdown[];
  groupProfiles: GroupEthicsProfile[];
  coverage: number;
  classifiedCount: number;
}

export function aggregatePerspectives(params: {
  records: MessageRecord[];
  assignments: Map<string, PerspectiveAssignment>;
  groupStats: GroupStat[];
  substantiveCount: number;
}): PerspectiveAnalysis {
  const { records, assignments, groupStats, substantiveCount } = params;
  const recordById = new Map(records.map((record) => [record.id, record]));

  const emptyCounts = () =>
    ETHICAL_FRAMEWORKS.reduce(
      (acc, definition) => {
        acc[definition.key] = 0;
        return acc;
      },
      {} as Record<FrameworkKey, number>
    );

  const byFramework = new Map<
    FrameworkKey,
    {
      count: number;
      groups: Set<string>;
      quotes: Array<{ record: MessageRecord; score: number }>;
    }
  >();
  for (const definition of ETHICAL_FRAMEWORKS) {
    byFramework.set(definition.key, { count: 0, groups: new Set(), quotes: [] });
  }

  const groupMatrix = new Map<string, Record<FrameworkKey, number>>();
  for (const stat of groupStats) {
    groupMatrix.set(stat.id, emptyCounts());
  }

  let matchedAssignments = 0;

  for (const [messageId, assignment] of assignments) {
    const record = recordById.get(messageId);
    if (!record) continue;

    const bucket = byFramework.get(assignment.framework);
    if (!bucket) continue;

    matchedAssignments += 1;
    bucket.count += 1;
    bucket.groups.add(record.groupId);
    bucket.quotes.push({ record, score: assignment.score });

    const matrixRow = groupMatrix.get(record.groupId);
    if (matrixRow) matrixRow[assignment.framework] += 1;
  }

  const totalClassified = matchedAssignments;

  const frameworks: FrameworkBreakdown[] = ETHICAL_FRAMEWORKS.map((definition) => {
    const bucket = byFramework.get(definition.key)!;
    const seenGroups = new Set<string>();
    const quotes: AnalyticsEvidence[] = [];

    for (const quote of bucket.quotes.sort((a, b) => b.score - a.score)) {
      if (seenGroups.has(quote.record.groupId)) continue;
      seenGroups.add(quote.record.groupId);
      quotes.push(evidenceFrom(quote.record, quote.score));
      if (quotes.length >= 3) break;
    }

    return {
      key: definition.key,
      label: definition.label,
      short: definition.short,
      color: definition.color,
      count: bucket.count,
      groupCount: bucket.groups.size,
      share: totalClassified > 0 ? bucket.count / totalClassified : 0,
      quotes,
    };
  });

  const groupProfiles: GroupEthicsProfile[] = groupStats.map((stat) => {
    const counts = groupMatrix.get(stat.id) ?? emptyCounts();

    let dominant: FrameworkKey | null = null;
    let dominantCount = 0;
    for (const definition of ETHICAL_FRAMEWORKS) {
      const count = counts[definition.key];
      if (count > dominantCount) {
        dominant = definition.key;
        dominantCount = count;
      }
    }

    return {
      groupId: stat.id,
      groupLabel: stat.label,
      color: stat.color,
      classified: ETHICAL_FRAMEWORKS.reduce(
        (total, definition) => total + counts[definition.key],
        0
      ),
      messages: stat.messages,
      speakers: stat.speakers,
      byFramework: counts,
      dominantFramework: dominant,
    };
  });

  groupProfiles.sort((a, b) =>
    a.groupLabel.localeCompare(b.groupLabel, undefined, { numeric: true })
  );

  return {
    frameworks,
    groupProfiles,
    coverage:
      substantiveCount > 0
        ? Math.min(1, totalClassified / substantiveCount)
        : 0,
    classifiedCount: totalClassified,
  };
}

