import OpenAI from 'openai';
import { cacheGet, cacheSet } from './cache';
import { dotProduct, embedTexts, hashText, normalizeVector } from './embeddings';
import { isSubstantiveText, shortExcerpt, type MessageRecord } from './records';
import type { AnalyticsEvidence, GroupAnswerTheme } from './types';

/**
 * Group Answers pipeline
 * ----------------------
 * 1. Normalise each statement into a short canonical claim (one cached LLM
 *    call — this removes filler and makes paraphrase similarity meaningful).
 * 2. Embed the claims and cluster them in vector space with a conservative
 *    cosine threshold. Vectors do the heavy lifting.
 * 3. Consolidate near-duplicate clusters: one cached LLM call sees the cluster
 *    representatives together and merges only those that state the same answer.
 *
 * Step 3 exists because "same answer, different words" and "different answer,
 * same vocabulary" overlap in cosine space (roughly 0.55-0.80). Showing the
 * model *all* clusters at once avoids the chaining errors of pairwise merging,
 * and it never invents a claim — it only reconciles what the vectors produced.
 */
const CLUSTER_SIMILARITY = 0.7;
const MAX_THEMES = 8;
const MAX_QUOTES = 3;
const MAX_STATEMENTS = 120;
const MAX_CLUSTER_ITERATIONS = 2;
const CLAIM_CACHE_TTL_SECONDS = 900;
const CLUSTER_CACHE_TTL_SECONDS = 900;

interface Statement {
  record: MessageRecord;
  claim: string;
  vector: number[];
}

interface WorkingCluster {
  members: Statement[];
  sum: number[];
}

function centroidOf(sum: number[]): number[] {
  return normalizeVector(sum);
}

function addToVector(sum: number[], vector: number[]) {
  for (let index = 0; index < vector.length; index += 1) {
    sum[index] += vector[index];
  }
}

function uniqueGroupCount(members: Statement[]): number {
  return new Set(members.map((member) => member.record.groupId)).size;
}

function clusterSimilarity(): number {
  const raw = Number(process.env.CHROMA_ANSWER_SIMILARITY);
  return Number.isFinite(raw) && raw > 0 && raw < 1 ? raw : CLUSTER_SIMILARITY;
}

/** Greedy centroid clustering over normalized claim vectors. */
function clusterByThreshold(
  statements: Statement[],
  threshold: number
): WorkingCluster[] {
  const clusters: WorkingCluster[] = [];

  for (const statement of [...statements].sort((a, b) =>
    a.record.createdAt.localeCompare(b.record.createdAt)
  )) {
    let bestIndex = -1;
    let bestSimilarity = -1;

    for (let index = 0; index < clusters.length; index += 1) {
      const similarity = dotProduct(
        statement.vector,
        centroidOf(clusters[index].sum)
      );
      if (similarity > bestSimilarity) {
        bestSimilarity = similarity;
        bestIndex = index;
      }
    }

    if (bestIndex >= 0 && bestSimilarity >= threshold) {
      clusters[bestIndex].members.push(statement);
      addToVector(clusters[bestIndex].sum, statement.vector);
    } else {
      clusters.push({ members: [statement], sum: [...statement.vector] });
    }
  }

  return clusters;
}

/** The statement closest to the cluster centroid — used as its representative. */
function centralStatement(cluster: WorkingCluster): Statement {
  const center = centroidOf(cluster.sum);
  let best = cluster.members[0];
  let bestSimilarity = Number.NEGATIVE_INFINITY;

  for (const member of cluster.members) {
    const similarity = dotProduct(member.vector, center);
    if (similarity > bestSimilarity) {
      bestSimilarity = similarity;
      best = member;
    }
  }

  return best;
}

function mergeClusterGroups(
  clusters: WorkingCluster[],
  groups: number[][]
): WorkingCluster[] {
  const parent = clusters.map((_, index) => index);
  const find = (value: number): number =>
    parent[value] === value ? value : (parent[value] = find(parent[value]));

  for (const group of groups) {
    for (let index = 1; index < group.length; index += 1) {
      const rootA = find(group[0]);
      const rootB = find(group[index]);
      if (rootA !== rootB) parent[rootA] = rootB;
    }
  }

  const merged = new Map<number, WorkingCluster>();
  clusters.forEach((cluster, index) => {
    const root = find(index);
    const existing = merged.get(root);
    if (existing) {
      existing.members.push(...cluster.members);
      addToVector(existing.sum, cluster.sum);
    } else {
      merged.set(root, { members: [...cluster.members], sum: [...cluster.sum] });
    }
  });

  return [...merged.values()];
}

let llmClient: OpenAI | null = null;

function getLLMClient(): OpenAI | null {
  if (!process.env.OPENAI_API_KEY) return null;
  if (!llmClient) {
    llmClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      timeout: 25_000,
      maxRetries: 1,
    });
  }
  return llmClient;
}

export interface ClaimResult {
  claims: Map<string, string>;
  source: 'llm' | 'extractive';
}

/** Normalise statements into short canonical claims (cached by content). */
export async function canonicalizeStatements(
  questionContent: string,
  records: MessageRecord[]
): Promise<ClaimResult> {
  const fallback = new Map<string, string>(
    records.map((record) => [record.id, shortExcerpt(record.text, 14)])
  );

  const client = getLLMClient();
  if (!client || records.length < 2) {
    return { claims: fallback, source: 'extractive' };
  }

  const signature = records.map((record) => record.text).join('|');
  const cacheKey = `analytics:claims:${hashText(`${questionContent}::${signature}`)}`;
  const cached = await cacheGet<Array<{ id: string; claim: string }>>(cacheKey);
  if (cached && cached.length > 0) {
    return {
      claims: new Map(cached.map((entry) => [entry.id, entry.claim])),
      source: 'llm',
    };
  }

  try {
    const completion = await client.chat.completions.create({
      model: process.env.ANALYTICS_LABEL_MODEL || 'gpt-4o-mini',
      temperature: 0,
      max_tokens: 4096,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `You normalise student statements from a classroom discussion.

DISCUSSION QUESTION:
${questionContent}

For each numbered statement, rewrite it as a SHORT, neutral claim (max 14 words) that captures the specific position the student is taking.

RULES
- Preserve the student's stance. Never add arguments they did not make.
- Strip filler ("I think", "like", "you know").
- Keep statements that differ in their reasoning distinct — do not copy one claim onto another.
- No numbering, no quotation marks, no trailing period.

Return ONLY JSON:
{ "claims": [ { "i": 1, "claim": "..." } ] }`,
        },
        {
          role: 'user',
          content: JSON.stringify(
            records.map((record, index) => ({ i: index + 1, text: record.text }))
          ),
        },
      ],
    });

    const raw = completion.choices[0]?.message?.content;
    if (!raw) return { claims: fallback, source: 'extractive' };

    const parsed = JSON.parse(raw) as {
      claims?: Array<{ i?: number; claim?: string }>;
    };

    const claims = new Map(fallback);
    for (const entry of parsed.claims ?? []) {
      if (typeof entry.i !== 'number' || !entry.claim) continue;
      const record = records[entry.i - 1];
      if (!record) continue;
      claims.set(
        record.id,
        entry.claim
          .replace(/^["'“]|["'”]$/g, '')
          .replace(/[.。]+$/, '')
          .trim()
      );
    }

    await cacheSet(
      cacheKey,
      Array.from(claims.entries()).map(([id, claim]) => ({ id, claim })),
      CLAIM_CACHE_TTL_SECONDS
    );

    return { claims, source: 'llm' };
  } catch (error) {
    console.warn('[analytics] Claim normalisation failed, using raw text:', error);
    return { claims: fallback, source: 'extractive' };
  }
}


/**
 * Ask the model which vector clusters are the same answer in different words.
 * It sees every cluster at once (label-like representatives + contributing
 * groups), so it cannot chain unrelated merges.
 */
async function consolidateClusters(
  questionContent: string,
  clusters: WorkingCluster[]
): Promise<WorkingCluster[]> {
  if (clusters.length < 2) return clusters;

  const client = getLLMClient();
  if (!client) return clusters;

  const payload = clusters.map((cluster, index) => ({
    id: `g${index + 1}`,
    statements: cluster.members.slice(0, 4).map((member) => member.claim),
    groups: [...new Set(cluster.members.map((member) => member.record.groupLabel))],
  }));

  const cacheKey = `analytics:cluster-merges:v2:${hashText(
    `${questionContent}::${JSON.stringify(payload)}`
  )}`;

  let merges = await cacheGet<string[][]>(cacheKey);

  if (!Array.isArray(merges)) {
    try {
      const completion = await client.chat.completions.create({
        model: process.env.ANALYTICS_VERIFY_MODEL || 'gpt-4o',
        temperature: 0,
        max_tokens: 1000,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `You consolidate answer groups from a classroom discussion.

DISCUSSION QUESTION:
${questionContent}

Each group below contains student statements that already share similar wording.
Some groups express THE SAME answer in different words; others are genuinely different answers that share a topic.

TASK: return groups of ids that should be merged.

RULES
- Merge only when the groups take the same position AND want the same thing to happen.
- Never merge groups that take different positions, even if they mention the same topic or technology.
- Different justifications mean different answers: "require consent" vs "allow training because the overall benefit is larger" must stay separate. "Require consent" vs "pay creators compensation" must stay separate.
- If nothing should be merged, return an empty list.

Return ONLY JSON:
{ "merges": [ ["g1", "g3"] ] }`,
          },
          { role: 'user', content: JSON.stringify(payload) },
        ],
      });

      const raw = completion.choices[0]?.message?.content;
      if (!raw) return clusters;

      const parsed = JSON.parse(raw) as { merges?: unknown };
      if (!Array.isArray(parsed.merges)) return clusters;

      merges = (parsed.merges as unknown[])
        .map((group) =>
          Array.isArray(group) ? group.filter((id): id is string => typeof id === 'string') : []
        )
        .filter((group) => group.length > 1);

      await cacheSet(cacheKey, merges, CLUSTER_CACHE_TTL_SECONDS);
    } catch (error) {
      console.warn('[analytics] Cluster consolidation failed:', error);
      return clusters;
    }
  }

  const indexById = new Map(payload.map((entry, index) => [entry.id, index]));
  const groups: number[][] = [];

  for (const merge of merges ?? []) {
    const indexes = merge
      .map((id) => indexById.get(id))
      .filter((value): value is number => typeof value === 'number');
    if (indexes.length > 1) groups.push(indexes);
  }

  if (groups.length === 0) return clusters;
  return mergeClusterGroups(clusters, groups);
}

function buildEvidence(member: Statement, similarity: number): AnalyticsEvidence {
  return {
    messageId: member.record.id,
    text: member.record.text,
    username: member.record.username,
    groupId: member.record.groupId,
    groupLabel: member.record.groupLabel,
    createdAt: member.record.createdAt,
    score: Number(similarity.toFixed(3)),
  };
}

function quotesForCluster(cluster: WorkingCluster): AnalyticsEvidence[] {
  const center = centroidOf(cluster.sum);
  const scored = cluster.members
    .map((member) => ({ member, similarity: dotProduct(member.vector, center) }))
    .sort((a, b) => b.similarity - a.similarity);

  const seenGroups = new Set<string>();
  const quotes: AnalyticsEvidence[] = [];

  for (const { member, similarity } of scored) {
    if (seenGroups.has(member.record.groupId) && quotes.length > 0) continue;
    seenGroups.add(member.record.groupId);
    quotes.push(buildEvidence(member, similarity));
    if (quotes.length >= MAX_QUOTES) break;
  }

  return quotes;
}


/**
 * Build the "Group Answers" panel: canonical claims → vector clustering →
 * cluster consolidation → themes with group attribution and evidence.
 */
export async function buildGroupAnswerThemes(params: {
  questionContent: string;
  records: MessageRecord[];
  totalGroups: number;
}): Promise<GroupAnswerTheme[]> {
  const { questionContent, records, totalGroups } = params;
  const usable = records.filter((record) => isSubstantiveText(record.text));
  if (usable.length === 0) return [];

  // Drop exact duplicates from the same speaker (voice transcription repeats).
  const deduped = new Map<string, MessageRecord>();
  for (const record of usable) {
    const key = `${record.groupId}::${record.username}::${record.text
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, '')
      .replace(/\s+/g, ' ')
      .trim()}`;
    if (!deduped.has(key)) deduped.set(key, record);
  }

  const candidates = [...deduped.values()].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );

  // Keep the model prompts bounded while preserving coverage across the question.
  const step = Math.max(1, Math.ceil(candidates.length / MAX_STATEMENTS));
  const limited = candidates
    .filter((_, index) => index % step === 0)
    .slice(0, MAX_STATEMENTS);

  const { claims, source } = await canonicalizeStatements(questionContent, limited);
  const claimTexts = limited.map(
    (record) => claims.get(record.id) ?? shortExcerpt(record.text, 14)
  );
  const claimVectors = await embedTexts(claimTexts);

  const statements: Statement[] = limited.map((record, index) => ({
    record,
    claim: claimTexts[index],
    vector: normalizeVector(claimVectors[index]),
  }));

  let clusters = clusterByThreshold(statements, clusterSimilarity());

  for (let iteration = 0; iteration < MAX_CLUSTER_ITERATIONS; iteration += 1) {
    if (clusters.length < 2) break;
    const before = clusters.length;
    clusters = await consolidateClusters(questionContent, clusters);
    if (clusters.length === before) break;
  }

  if (clusters.length === 0) return [];

  clusters.sort((a, b) => {
    const groupDelta = uniqueGroupCount(b.members) - uniqueGroupCount(a.members);
    if (groupDelta !== 0) return groupDelta;
    return b.members.length - a.members.length;
  });

  return clusters.slice(0, MAX_THEMES).map((cluster, index) => {
    const center = centroidOf(cluster.sum);
    const scored = cluster.members
      .map((member) => ({ member, similarity: dotProduct(member.vector, center) }))
      .sort((a, b) => b.similarity - a.similarity);

    const representative = centralStatement(cluster).claim;
    const cohesion =
      scored.reduce((total, entry) => total + entry.similarity, 0) / scored.length;

    const perGroup = new Map<string, { label: string; count: number }>();
    for (const member of cluster.members) {
      const entry = perGroup.get(member.record.groupId);
      if (entry) entry.count += 1;
      else
        perGroup.set(member.record.groupId, {
          label: member.record.groupLabel,
          count: 1,
        });
    }

    const groups = [...perGroup.entries()]
      .map(([groupId, entry]) => ({
        id: groupId,
        label: entry.label,
        messageCount: entry.count,
      }))
      .sort((a, b) => b.messageCount - a.messageCount);

    return {
      id: `theme_${index + 1}`,
      label: representative.charAt(0).toUpperCase() + representative.slice(1),
      summary:
        groups.length > 1
          ? `Converging answer — ${groups.length} groups made this point independently.`
          : 'Raised in a single group so far.',
      messageCount: cluster.members.length,
      groupCount: groups.length,
      groups,
      quotes: quotesForCluster(cluster),
      shareOfGroups: totalGroups > 0 ? Math.min(1, groups.length / totalGroups) : 0,
      cohesion: Number(cohesion.toFixed(3)),
      source,
    } satisfies GroupAnswerTheme;
  });
}

