/**
 * Text formatting shared by the panel and the board. Pure functions so the wording
 * rules of docs/SPEC.md §8 can be tested without a browser.
 */

import type { ClockView } from '../engine/view';

export { factLabel, valueText } from '../engine/labels';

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
