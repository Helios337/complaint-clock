/**
 * Determination (REQ-006). Every rule in the packs for the jurisdictions the record
 * covers is evaluated against confirmed facts only, and every evaluation leaves a
 * trace line. The engine never decides to stay silent.
 */

import { makeClock } from './clocks';
import { factLabel, valueText } from './labels';
import { rulesFor } from './packs';
import type {
  Clock,
  ConfirmedFact,
  DeterminationOutcome,
  FactKey,
  FactValue,
  Jurisdiction,
  Predicate,
  TraceEntry,
} from './types';

export interface DecisionInput {
  jurisdictions: readonly Jurisdiction[];
  facts: readonly ConfirmedFact[];
  /** Awareness date, basis for every report and correction-removal clock. */
  awarenessDate: string;
  /** Only present when a prior report exists and new information arrived. */
  newInformationDate?: string;
  /** Facts the record knows about but a human has not confirmed. */
  unconfirmed?: readonly FactKey[];
}

export interface Decision {
  outcome: DeterminationOutcome;
  reportable: boolean;
  clocks: Clock[];
  trace: TraceEntry[];
}

type FactMap = Map<FactKey, FactValue>;

const factMapOf = (facts: readonly ConfirmedFact[]): FactMap => {
  const map: FactMap = new Map();
  for (const entry of facts) map.set(entry.fact, entry.value);
  return map;
};

const factsOf = (predicate: Predicate): FactKey[] => {
  switch (predicate.kind) {
    case 'always':
      return [];
    case 'fact':
    case 'fact-in':
      return [predicate.fact];
    default:
      return predicate.of.flatMap(factsOf);
  }
};

/**
 * Evaluates a predicate and explains the result in full sentences. The reason names the
 * fact that decided it, or names unconfirmed facts that were treated as absent.
 */
export const evaluatePredicate = (
  predicate: Predicate,
  facts: FactMap,
  unconfirmed: readonly FactKey[] = [],
): { applies: boolean; reason: string } => {
  const ask = (fact: FactKey): { known: boolean; value?: FactValue; note: string } => {
    if (facts.has(fact)) return { known: true, value: facts.get(fact), note: `${factLabel(fact)}: ${valueText(facts.get(fact))}.` };
    if (unconfirmed.includes(fact)) return { known: false, note: `${factLabel(fact)}: not confirmed yet, so it does not count.` };
    return { known: false, note: `${factLabel(fact)}: not recorded.` };
  };

  switch (predicate.kind) {
    case 'always':
      return { applies: true, reason: 'Always applies.' };
    case 'fact': {
      const lookup = ask(predicate.fact);
      return { applies: lookup.known && lookup.value === predicate.equals, reason: lookup.note };
    }
    case 'fact-in': {
      const lookup = ask(predicate.fact);
      const applies = lookup.known && predicate.values.includes(lookup.value as never);
      return { applies, reason: lookup.note };
    }
    case 'all': {
      const results = predicate.of.map((sub) => evaluatePredicate(sub, facts, unconfirmed));
      const failed = results.find((result) => !result.applies);
      return {
        applies: failed === undefined,
        reason: failed ? failed.reason : results.map((result) => result.reason).join(' '),
      };
    }
    case 'any': {
      const results = predicate.of.map((sub) => evaluatePredicate(sub, facts, unconfirmed));
      const met = results.find((result) => result.applies);
      return {
        applies: met !== undefined,
        reason: met
          ? met.reason
          : results.map((result) => result.reason).join(' '),
      };
    }
  }
};

/** Unconfirmed facts the rule depends on that the reason has not already named. */
const alsoUnconfirmedText = (predicate: Predicate, unconfirmed: readonly FactKey[], reason: string): string => {
  const missing = factsOf(predicate)
    .filter((fact) => unconfirmed.includes(fact))
    .map(factLabel)
    .filter((label) => !reason.includes(`${label}:`));
  return missing.length > 0 ? ` Also not confirmed: ${missing.join(', ')}.` : '';
};

/**
 * Runs every rule for the covered jurisdictions. Within a category and jurisdiction
 * the earliest due date wins, so the 2-day threat rule outranks the 15-day rule
 * instead of producing two competing deadlines.
 */
export const evaluateDecision = (input: DecisionInput): Decision => {
  const facts = factMapOf(input.facts);
  const unconfirmed = input.unconfirmed ?? [];
  const trace: TraceEntry[] = [];
  const candidates: Clock[] = [];

  for (const jurisdiction of input.jurisdictions) {
    for (const rule of rulesFor(jurisdiction)) {
      const basisDate =
        rule.basis === 'new_information' ? input.newInformationDate : input.awarenessDate;

      if (!basisDate) {
        trace.push({
          ruleId: rule.id,
          jurisdiction: rule.jurisdiction,
          citation: rule.citation,
          applies: false,
          reason: 'No date for new information is recorded.',
        });
        continue;
      }

      const evaluation = evaluatePredicate(rule.appliesWhen, facts, unconfirmed);
      trace.push({
        ruleId: rule.id,
        jurisdiction: rule.jurisdiction,
        citation: rule.citation,
        applies: evaluation.applies,
        reason: evaluation.applies
          ? evaluation.reason
          : `${evaluation.reason}${alsoUnconfirmedText(rule.appliesWhen, unconfirmed, evaluation.reason)}`,
      });

      if (evaluation.applies) candidates.push(makeClock(rule, basisDate, 'confirmed'));
    }
  }

  // One live clock per (jurisdiction, category): the earliest due date wins.
  const winners = new Map<string, Clock>();
  for (const clock of candidates) {
    const rule = rulesFor(clock.jurisdiction).find((entry) => entry.id === clock.ruleId);
    const key = `${clock.jurisdiction}:${rule?.category ?? 'report'}`;
    const current = winners.get(key);
    if (!current || clock.dueDate < current.dueDate) winners.set(key, clock);
  }

  const clocks = [...winners.values()].sort(
    (a, b) => a.dueDate.localeCompare(b.dueDate) || a.ruleId.localeCompare(b.ruleId),
  );

  // Say why a rule that applies did not produce a clock, and never drop the
  // conservative intake clock silently.
  const wonIds = new Set(clocks.map((clock) => clock.id));
  for (const clock of candidates) {
    if (wonIds.has(clock.id)) continue;
    const entry = trace.find((item) => item.ruleId === clock.ruleId);
    if (entry) {
      entry.reason = `${entry.reason} Superseded by an earlier deadline for the same report.`;
    }
  }

  const reportable = clocks.length > 0;
  if (reportable) {
    for (const jurisdiction of input.jurisdictions) {
      const conservative = rulesFor(jurisdiction).find((rule) => rule.authority === 'conservative');
      if (!conservative) continue;
      const won = clocks.find(
        (clock) => clock.jurisdiction === jurisdiction && clock.ruleId === conservative.id,
      );
      if (won) continue;
      const entry = trace.find((item) => item.ruleId === conservative.id);
      if (entry && !entry.applies) {
        entry.reason = `${entry.reason} The provisional deadline from this rule was superseded because the confirmed facts support a longer window.`;
      }
    }
  }

  return { outcome: reportable ? 'reportable' : 'not_reportable', reportable, clocks, trace };
};
