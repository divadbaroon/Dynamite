/** A message enriched with its Chroma vector and dashboard metadata. */
export interface MessageRecord {
  /** Supabase message id (not the Chroma record id) */
  id: string;
  text: string;
  /** L2-normalised embedding so similarity is a dot product */
  embedding: number[];
  groupId: string;
  groupLabel: string;
  groupColor: string;
  username: string;
  createdAt: string;
  point: number;
}

const ACKNOWLEDGEMENT =
  /^(yes|yeah|yep|no|nope|ok|okay|sure|right|true|agreed?|i agree|same|exactly|good point|nice|thanks?|thank you|hmm+|lol)[.!? ]*$/i;

/**
 * Decide whether a statement can carry an answer at all.
 *
 * This is deliberately conservative: short acknowledgements add noise to both
 * clustering and framework matching, and they are not evidence of reasoning.
 */
export function isSubstantiveText(text: string): boolean {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length < 15) return false;
  if (ACKNOWLEDGEMENT.test(cleaned)) return false;
  if (/^https?:\/\//i.test(cleaned)) return false;
  if (/^(\.+|\?+|-+)$/.test(cleaned)) return false;

  const words = cleaned.split(' ').filter(Boolean);
  if (words.length < 4) return false;

  return true;
}

export function shortExcerpt(text: string, maxWords = 14): string {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  if (words.length <= maxWords) return text.trim();
  return `${words.slice(0, maxWords).join(' ')}…`;
}
