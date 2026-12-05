/**
 * Shared types for the Chroma-backed Discussion Monitor analytics.
 *
 * This module is intentionally dependency-free so that both server code
 * (Chroma queries, clustering) and client components (dashboard rendering)
 * can import from it.
 */

export type FrameworkKey =
  | 'utilitarian'
  | 'deontological'
  | 'justice'
  | 'virtue'
  | 'care';

export interface FrameworkDefinition {
  key: FrameworkKey;
  /** Full name shown in legends / tooltips */
  label: string;
  /** Compact name used in matrices */
  short: string;
  /** One-line description of the underlying principle */
  principle: string;
  /** Accent colour (hex) used across the dashboard */
  color: string;
}

export const ETHICAL_FRAMEWORKS: FrameworkDefinition[] = [
  {
    key: 'utilitarian',
    label: 'Utilitarian',
    short: 'Utility',
    principle: 'Maximises overall benefit and minimises total harm',
    color: '#2563eb',
  },
  {
    key: 'deontological',
    label: 'Rights & Duties',
    short: 'Rights',
    principle: 'Respects rights, consent and moral duties regardless of outcome',
    color: '#7c3aed',
  },
  {
    key: 'justice',
    label: 'Justice & Fairness',
    short: 'Justice',
    principle: 'Distributes benefits and burdens fairly between parties',
    color: '#0d9488',
  },
  {
    key: 'virtue',
    label: 'Virtue Ethics',
    short: 'Virtue',
    principle: 'Asks what an honest, responsible person would do',
    color: '#d97706',
  },
  {
    key: 'care',
    label: 'Care Ethics',
    short: 'Care',
    principle: 'Centres relationships, vulnerability and responsiveness to need',
    color: '#db2777',
  },
];

export const FRAMEWORK_BY_KEY: Record<FrameworkKey, FrameworkDefinition> =
  ETHICAL_FRAMEWORKS.reduce((acc, framework) => {
    acc[framework.key] = framework;
    return acc;
  }, {} as Record<FrameworkKey, FrameworkDefinition>);

export const GROUP_COLORS = [
  '#0ea5e9',
  '#8b5cf6',
  '#f59e0b',
  '#10b981',
  '#ef4444',
  '#6366f1',
  '#14b8a6',
  '#ec4899',
  '#84cc16',
  '#f97316',
];

export type VectorStoreKind = 'chroma-cloud' | 'chroma-server';

export interface AnalyticsEvidence {
  messageId: string;
  text: string;
  username: string;
  groupId: string;
  groupLabel: string;
  createdAt: string;
  /** Semantic similarity (0-1) to whatever produced this evidence */
  score: number;
}

export interface GroupAnswerTheme {
  id: string;
  label: string;
  summary: string;
  /** Number of statements that belong to this semantic cluster */
  messageCount: number;
  /** Number of distinct groups that contributed to the cluster */
  groupCount: number;
  groups: Array<{ id: string; label: string; messageCount: number }>;
  quotes: AnalyticsEvidence[];
  /** groupCount / totalGroups (0-1) */
  shareOfGroups: number;
  /** Average cosine similarity of members to the cluster centroid (0-1) */
  cohesion: number;
  /** Whether the label came from the LLM or was extracted verbatim */
  source: 'llm' | 'extractive';
}

export interface FrameworkBreakdown {
  key: FrameworkKey;
  label: string;
  short: string;
  color: string;
  /** Statements classified into this framework */
  count: number;
  /** Distinct groups that contributed statements */
  groupCount: number;
  /** count / totalClassified (0-1) */
  share: number;
  quotes: AnalyticsEvidence[];
}

export interface GroupEthicsProfile {
  groupId: string;
  groupLabel: string;
  color: string;
  /** Statements classified into any framework */
  classified: number;
  /** All statements captured for this group in the question */
  messages: number;
  speakers: string[];
  byFramework: Record<FrameworkKey, number>;
  dominantFramework: FrameworkKey | null;
}

export interface ActivityPoint {
  /** Seconds since question start */
  offsetSeconds: number;
  label: string;
  messages: number;
  groups: number;
}

export interface QuestionAnalytics {
  index: number;
  content: string;
  startAt: string | null;
  endAt: string | null;
  /** Whether the question has started by the requested `until` timestamp */
  started: boolean;
  messages: number;
  substantiveMessages: number;
  groups: number;
  students: number;
  themes: GroupAnswerTheme[];
  frameworks: FrameworkBreakdown[];
  /** classified / substantiveMessages (0-1) */
  ethicsCoverage: number;
  groupProfiles: GroupEthicsProfile[];
  activity: ActivityPoint[];
  insight: string | null;
}

export interface GroupSummary {
  id: string;
  label: string;
  color: string;
  number: number | null;
  messages: number;
  speakers: string[];
  firstActiveAt: string | null;
  lastActiveAt: string | null;
}

export interface AnalyticsEngineInfo {
  vectorStore: VectorStoreKind | 'unavailable';
  vectorStoreTarget: string;
  embeddingModel: string;
  indexedMessages: number;
  pendingMessages: number;
  /** Populated when Chroma/embeddings failed but analytics were still produced */
  warning: string | null;
  durationsMs: {
    sync: number;
    fetch: number;
    themes: number;
    perspectives: number;
    total: number;
  };
}

export interface SessionAnalytics {
  sessionId: string;
  title: string;
  generatedAt: string;
  /** ISO timestamp the analytics were cut off at (time scrubber), or null */
  until: string | null;
  discussionStartedAt: string | null;
  currentQuestionIndex: number;
  totals: {
    messages: number;
    substantiveMessages: number;
    groups: number;
    students: number;
  };
  questions: QuestionAnalytics[];
  groups: GroupSummary[];
  engine: AnalyticsEngineInfo;
}

export interface AnalyticsApiResponse {
  success: boolean;
  data?: SessionAnalytics;
  error?: string;
  hint?: string;
}

/** Format seconds as m:ss (used by activity axes and KPI cards). */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

/** Stable "Group 3" label regardless of whether a row exists in the DB. */
export function makeGroupLabel(
  number: number | null | undefined,
  fallbackId?: string
): string {
  if (typeof number === 'number' && Number.isFinite(number)) {
    return `Group ${number}`;
  }
  if (fallbackId) {
    return `Group ${fallbackId.slice(0, 4)}`;
  }
  return 'Unassigned';
}
