/**
 * Clock derivation. A clock depends on a rule and a basis date, nothing else.
 * See docs/SPEC.md §4.3.
 */

import { addCalendarDays, addWorkdays } from './dates';
import { holidaysAround } from './holidays';
import type { Clock, ClockState, Rule } from './types';

export const dueDateFor = (rule: Rule, basisDate: string): string =>
  rule.dayType === 'calendar'
    ? addCalendarDays(basisDate, rule.days)
    : addWorkdays(basisDate, rule.days, holidaysAround(basisDate));

export const makeClock = (rule: Rule, basisDate: string, state: ClockState): Clock => ({
  id: `${rule.jurisdiction}:${rule.id}`,
  jurisdiction: rule.jurisdiction,
  ruleId: rule.id,
  ruleLabel: rule.label,
  basisDate,
  dueDate: dueDateFor(rule, basisDate),
  totalDays: rule.days,
  state,
  citation: rule.citation,
});
