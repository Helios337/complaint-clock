import type { Jurisdiction, Rule } from '../types';
import { euMdrRules } from './euMdr';
import { usFdaRules } from './usFda';

/** Every rule the determination runs. See docs/SPEC.md §4.6. */
export const allRules: Rule[] = [...usFdaRules, ...euMdrRules];

export const ruleById = (id: string): Rule => {
  const rule = allRules.find((candidate) => candidate.id === id);
  if (!rule) throw new Error(`Unknown rule: ${id}`);
  return rule;
};

/** A rule in words. Stored traces can name a rule that has since left the packs, so this never throws. */
export const ruleLabel = (id: string): string => allRules.find((rule) => rule.id === id)?.label ?? id;

export const rulesFor = (jurisdiction: Jurisdiction): Rule[] =>
  allRules.filter((rule) => rule.jurisdiction === jurisdiction);

/** The shortest window a pack contains, used for provisional clocks at intake. */
export const conservativeRule = (jurisdiction: Jurisdiction): Rule => {
  const rule = rulesFor(jurisdiction).find((candidate) => candidate.authority === 'conservative');
  if (!rule) throw new Error(`No conservative rule for ${jurisdiction}`);
  return rule;
};
