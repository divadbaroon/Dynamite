import {
  ETHICAL_FRAMEWORKS,
  type FrameworkKey,
  type GroupEthicsProfile,
  type QuestionAnalytics,
} from '@/lib/analytics/types';
import type { Message } from '@/types';

export interface EvidenceTag {
  themes: string[];
  frameworks: Array<{ label: string; color: string }>;
}

export type EvidenceIndex = Map<string, EvidenceTag>;

export function timeOfDay(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

export function relativeTime(iso?: string | null): string {
  if (!iso) return 'no activity';
  const timestamp = new Date(iso).getTime();
  if (!Number.isFinite(timestamp)) return 'no activity';

  const deltaSeconds = Math.round((Date.now() - timestamp) / 1000);
  if (deltaSeconds < 45) return 'just now';
  if (deltaSeconds < 90) return '1 min ago';
  if (deltaSeconds < 3600) return `${Math.round(deltaSeconds / 60)} min ago`;
  if (deltaSeconds < 7200) return '1 h ago';
  return `${Math.round(deltaSeconds / 3600)} h ago`;
}

export function initials(name: string): string {
  const parts = name.replace(/[^a-zA-Z0-9 ]/g, ' ').trim().split(/\s+/);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function frameworkCountsArray(counts: Record<FrameworkKey, number>): number[] {
  return ETHICAL_FRAMEWORKS.map((framework) => counts[framework.key] ?? 0);
}

function normalizeDistribution(values: number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return values.map(() => 0);
  return values.map((value) => value / total);
}

function klDivergence(p: number[], q: number[]): number {
  let total = 0;
  for (let i = 0; i < p.length; i += 1) {
    if (p[i] <= 0 || q[i] <= 0) continue;
    total += p[i] * Math.log2(p[i] / q[i]);
  }
  return total;
}

/** Jensen-Shannon divergence between two count vectors (0 = identical). */
export function distributionDivergence(a: number[], b: number[]): number {
  const p = normalizeDistribution(a);
  const q = normalizeDistribution(b);
  if (p.every((value) => value === 0) || q.every((value) => value === 0)) return 0;
  const midpoint = p.map((value, index) => (value + q[index]) / 2);
  return Math.max(0, 0.5 * klDivergence(p, midpoint) + 0.5 * klDivergence(q, midpoint));
}

export interface DistinctiveGroup {
  profile: GroupEthicsProfile;
  divergence: number;
}

/**
 * Which group's ethical profile deviates most from the cohort? That is the
 * genuinely interesting question a heatmap alone cannot answer.
 */
export function findDistinctiveGroup(
  profiles: GroupEthicsProfile[]
): DistinctiveGroup | null {
  const withReasoning = profiles.filter((profile) => profile.classified > 0);
  if (withReasoning.length < 2) return null;

  const cohort = ETHICAL_FRAMEWORKS.map((framework) =>
    withReasoning.reduce(
      (sum, profile) => sum + (profile.byFramework[framework.key] ?? 0),
      0
    )
  );

  let best: DistinctiveGroup | null = null;
  for (const profile of withReasoning) {
    const divergence = distributionDivergence(
      frameworkCountsArray(profile.byFramework),
      cohort
    );
    if (!best || divergence > best.divergence) {
      best = { profile, divergence };
    }
  }

  return best && best.divergence > 0.02 ? best : null;
}

/** Index every evidence message so the transcript can highlight it. */
export function buildEvidenceIndex(question: QuestionAnalytics): EvidenceIndex {
  const index: EvidenceIndex = new Map();

  const ensure = (messageId: string): EvidenceTag => {
    const existing = index.get(messageId);
    if (existing) return existing;
    const created: EvidenceTag = { themes: [], frameworks: [] };
    index.set(messageId, created);
    return created;
  };

  for (const theme of question.themes) {
    for (const quote of theme.quotes) {
      const tag = ensure(quote.messageId);
      if (!tag.themes.includes(theme.label)) tag.themes.push(theme.label);
    }
  }

  for (const framework of question.frameworks) {
    for (const quote of framework.quotes) {
      const tag = ensure(quote.messageId);
      if (!tag.frameworks.some((entry) => entry.label === framework.label)) {
        tag.frameworks.push({ label: framework.label, color: framework.color });
      }
    }
  }

  return index;
}

const UNASSIGNED = 'unassigned';

export function messageGroupKey(message: Message): string {
  return message.group_id && message.group_id.length > 0 ? message.group_id : UNASSIGNED;
}

/**
 * Mirror the server's question assignment so the transcript rail shows exactly
 * the messages the analytics counted.
 */
export function messageBelongsToQuestion(
  message: Message,
  question: QuestionAnalytics
): boolean {
  if (typeof message.current_point === 'number' && message.current_point >= 0) {
    return message.current_point === question.index;
  }

  if (question.startAt && question.endAt) {
    const createdAt = new Date(message.created_at).getTime();
    const start = new Date(question.startAt).getTime();
    const end = new Date(question.endAt).getTime();
    if (Number.isFinite(createdAt)) return createdAt >= start && createdAt < end;
  }

  return question.index === 0;
}

export function filterMessagesForQuestion(params: {
  messages: Message[];
  question: QuestionAnalytics;
  groupId?: string | null;
  until?: string | null;
}): Message[] {
  const { messages, question, groupId, until } = params;
  const untilMs = until ? new Date(until).getTime() : Number.POSITIVE_INFINITY;

  return messages.filter((message) => {
    if (groupId && messageGroupKey(message) !== groupId) return false;
    if (!messageBelongsToQuestion(message, question)) return false;
    if (Number.isFinite(untilMs)) {
      const createdAt = new Date(message.created_at).getTime();
      if (Number.isFinite(createdAt) && createdAt > untilMs) return false;
    }
    return true;
  });
}

