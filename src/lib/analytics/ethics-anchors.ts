import type { FrameworkKey } from './types';

/**
 * A curated library of ethical-reasoning utterances ("anchors").
 *
 * Each anchor is embedded once and stored in the `ethics_anchors` Chroma
 * collection. Student statements are embedded and matched against this library
 * with a k-NN query — this replaces brittle keyword/topic heuristics.
 *
 * Keep the phrasing natural: the anchors should look like things students
 * actually say, because the embedding model matches on meaning and register.
 */
export interface EthicsAnchor {
  framework: FrameworkKey;
  text: string;
}

export const ETHICS_ANCHOR_CORPUS: EthicsAnchor[] = [
  // Utilitarian / consequentialist
  {
    framework: 'utilitarian',
    text: 'We should choose the option that creates the greatest overall benefit for the most people.',
  },
  {
    framework: 'utilitarian',
    text: 'The total amount of good produced matters more than the claims of a small group.',
  },
  {
    framework: 'utilitarian',
    text: 'If the benefits to society are large enough they outweigh the harm done to a few individuals.',
  },
  {
    framework: 'utilitarian',
    text: 'We need to weigh the costs and benefits for everyone affected and pick the best overall outcome.',
  },
  {
    framework: 'utilitarian',
    text: 'Restricting innovation would reduce overall welfare, so it does more harm than good.',
  },
  {
    framework: 'utilitarian',
    text: 'The right decision maximizes net happiness and minimizes total suffering.',
  },
  {
    framework: 'utilitarian',
    text: 'It is acceptable as long as more people benefit than are hurt.',
  },

  // Deontological / rights-based
  {
    framework: 'deontological',
    text: 'People have inherent rights that cannot be violated just because it would benefit others.',
  },
  {
    framework: 'deontological',
    text: 'It is simply wrong in principle to use someone’s work without their permission.',
  },
  {
    framework: 'deontological',
    text: 'We have a moral duty to respect ownership and consent regardless of the consequences.',
  },
  {
    framework: 'deontological',
    text: 'Even if society gains, you cannot treat a person merely as a means to an end.',
  },
  {
    framework: 'deontological',
    text: 'Creators have a right to control how their work is used, full stop.',
  },
  {
    framework: 'deontological',
    text: 'Breaking a rule or a promise is wrong even when it leads to a better outcome.',
  },
  {
    framework: 'deontological',
    text: 'Consent is a non-negotiable moral requirement, not something to trade off.',
  },

  // Justice / fairness
  {
    framework: 'justice',
    text: 'The benefits and burdens should be distributed fairly among everyone involved.',
  },
  {
    framework: 'justice',
    text: 'It is unfair that companies profit from other people’s labor without compensating them.',
  },
  {
    framework: 'justice',
    text: 'We need to address the power imbalance between large corporations and individual creators.',
  },
  {
    framework: 'justice',
    text: 'Everyone deserves equal treatment and a fair share of what is produced.',
  },
  {
    framework: 'justice',
    text: 'The people who create the value should receive a just reward.',
  },
  {
    framework: 'justice',
    text: 'Systemic inequality means some voices are ignored, and that needs to be corrected.',
  },
  {
    framework: 'justice',
    text: 'It is not right that the wealthy few capture the gains while everyone else bears the cost.',
  },

  // Virtue ethics
  {
    framework: 'virtue',
    text: 'A responsible person would ask for consent because it reflects honesty and integrity.',
  },
  {
    framework: 'virtue',
    text: 'The question is what kind of character we want to develop and what a good professional would do.',
  },
  {
    framework: 'virtue',
    text: 'It is about being respectful and giving credit where credit is due.',
  },
  {
    framework: 'virtue',
    text: 'Acting with integrity matters more than following the letter of the law.',
  },
  {
    framework: 'virtue',
    text: 'We should cultivate habits of responsibility and humility in how we use these tools.',
  },
  {
    framework: 'virtue',
    text: 'A virtuous developer would not take advantage of creators just because they can.',
  },
  {
    framework: 'virtue',
    text: 'Honesty and fairness should guide our choices even when no one is watching.',
  },

  // Care ethics
  {
    framework: 'care',
    text: 'We should pay attention to the specific needs and vulnerability of the people affected.',
  },
  {
    framework: 'care',
    text: 'It matters that individual artists feel respected and supported, not just abstract rules.',
  },
  {
    framework: 'care',
    text: 'Relationships of trust between creators and technology companies need to be protected.',
  },
  {
    framework: 'care',
    text: 'We should respond with empathy to those who are harmed rather than just calculating costs.',
  },
  {
    framework: 'care',
    text: 'Caring for the community means listening to the people whose work is being used.',
  },
  {
    framework: 'care',
    text: 'The ethical thing is to look after the people we depend on and who depend on us.',
  },
  {
    framework: 'care',
    text: 'I worry about the individual creators who feel powerless and need someone to stand up for them.',
  },
];

/** Bump when the corpus changes so anchors are re-upserted on next boot. */
export const ETHICS_ANCHOR_VERSION = 'v1';

export function buildAnchorRecords() {
  return ETHICS_ANCHOR_CORPUS.map((anchor, index) => ({
    id: `anchor_${anchor.framework}_${index}`,
    framework: anchor.framework,
    text: anchor.text,
  }));
}
