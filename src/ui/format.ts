/**
 * Text formatting shared by the panel and the board. Pure functions so the wording
 * rules of docs/SPEC.md §8 can be tested without a browser.
 */

import type { ClockView } from '../engine/view';

export const FACT_LABEL: Record<string, string> = {
  outcome: 'Outcome',
  serious_public_health_threat: 'Serious public health threat',
  remedial_action_required: 'Remedial action required',
  correction_or_removal_planned: 'Correction or removal planned',
  unanticipated_serious_deterioration: 'Unanticipated serious deterioration',
  device_malfunction: 'Device malfunction',
  failure_mode: 'Failure mode',
  product: 'Product',
  model: 'Model',
  lot: 'Lot',
  implanted: 'Implanted',
};

export const factLabel = (fact: string): string => FACT_LABEL[fact] ?? fact;

/** Outcome codes in words. Free-text values such as a lot number are not in the map and stay as typed. */
const OUTCOME_TEXT: Record<string, string> = {
  death: 'Death',
  serious_injury: 'Serious injury',
  malfunction: 'Malfunction',
  no_harm: 'No harm',
};

export const valueText = (value: unknown): string => {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  const text = String(value);
  return OUTCOME_TEXT[text] ?? text;
};

export const remainingText = (days: number): string => {
  if (days < 0) return `${-days} ${-days === 1 ? 'day' : 'days'} overdue`;
  if (days === 0) return 'Due today';
  return `${days} ${days === 1 ? 'day' : 'days'} left`;
};

/** "18 of 30 days elapsed", so a reader knows how far into the window they are. */
export const progressText = (clock: Pick<ClockView, 'basisDate' | 'dueDate' | 'progress' | 'totalDays'>): string => {
  const elapsed = Math.round(clock.progress * clock.totalDays);
  return `${elapsed} of ${clock.totalDays} days elapsed`;
};

export const clockStateText = (state: 'provisional' | 'confirmed'): string =>
  state === 'provisional' ? 'Provisional' : 'Confirmed';

/**
 * Whether an actor is an Atlassian account rather than a label the app wrote, such as
 * "system", "demo" or "preview". Account ids are `<prefix>:<uuid>` or 24 hex characters.
 */
export const isAccountId = (actor: string): boolean => /^[\w-]+:[\w-]+$/.test(actor) || /^[0-9a-f]{24}$/.test(actor);
