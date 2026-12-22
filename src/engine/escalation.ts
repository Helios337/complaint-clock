/**
 * Urgency levels. Absolute remaining days only: a proportional rule was tried and
 * rejected because it escalated a 30-day clock at day 8.
 * See docs/SPEC.md §4.3 and §11.5.
 */

import { diffCalendarDays } from './dates';
import type { BoardUrgency, Clock, ComplaintRecord, Urgency } from './types';

/** Ascending severity. Index doubles as the escalation level. */
export const URGENCY_ORDER: readonly Urgency[] = [
  'on-track',
  'watch',
  'warning',
  'critical',
  'breached',
];

export const severityIndex = (urgency: Urgency): number => URGENCY_ORDER.indexOf(urgency);

export const remainingDays = (clock: Pick<Clock, 'dueDate'>, asOf: string): number =>
  diffCalendarDays(asOf, clock.dueDate);

export const classifyUrgency = (remaining: number): Urgency => {
  if (remaining < 0) return 'breached';
  if (remaining <= 2) return 'critical';
  if (remaining <= 5) return 'warning';
  if (remaining <= 10) return 'watch';
  return 'on-track';
};

export const clockUrgency = (clock: Clock, asOf: string): Urgency | 'filed' =>
  clock.filedAt ? 'filed' : classifyUrgency(remainingDays(clock, asOf));

/**
 * The worst urgency across confirmed, unfiled clocks. Provisional clocks never set
 * it: escalating on a guess trains people to ignore the warning.
 * No confirmed clock means nothing has been determined yet; all confirmed clocks
 * filed means there is nothing left to chase.
 */
export const worstUrgency = (clocks: readonly Clock[], asOf: string): BoardUrgency => {
  const confirmed = clocks.filter((clock) => clock.state === 'confirmed');
  const live = confirmed.filter((clock) => !clock.filedAt);
  if (live.length === 0) return confirmed.length > 0 ? 'filed' : 'undetermined';
  return live.reduce<Urgency>((worst, clock) => {
    const urgency = classifyUrgency(remainingDays(clock, asOf));
    return severityIndex(urgency) > severityIndex(worst) ? urgency : worst;
  }, 'on-track');
};

/** Labels written to Jira so dashboards and JQL work without the app. */
export const ESCALATION_LABELS: Record<Exclude<Urgency, 'on-track'>, string> = {
  watch: 'cc-watch',
  warning: 'cc-warning',
  critical: 'cc-critical',
  breached: 'cc-breached',
};

export interface EscalationAction {
  issueKey: string;
  clockId: string;
  ruleLabel: string;
  dueDate: string;
  remainingDays: number;
  level: Exclude<Urgency, 'on-track'>;
  /** Level recorded last run, or null the first time this clock escalates. */
  previous: Urgency | null;
  label: string;
  /** Label from the previous level, removed so the issue never shows two badges. */
  removeLabel?: string;
  comment: string;
}

const escalating = (urgency: Urgency): urgency is Exclude<Urgency, 'on-track'> => urgency !== 'on-track';

export const escalationComment = (action: Omit<EscalationAction, 'comment' | 'removeLabel' | 'previous'>): string => {
  const count = Math.abs(action.remainingDays);
  const days = `${count} ${count === 1 ? 'day' : 'days'}`;
  const when = action.remainingDays < 0 ? `${days} overdue` : action.remainingDays === 0 ? 'due today' : `${days} left`;
  return [
    `Complaint Clock: the ${action.ruleLabel} clock on ${action.issueKey} is now ${action.level} - ${when} (due ${action.dueDate}).`,
    'Decision support - requires human review and approval.',
  ].join('\n');
};

/**
 * Plans the escalation for every confirmed, unfiled clock whose urgency rose since the
 * last run. Pure: the caller posts the comments and writes the labels, then records the
 * level with markEscalated. Running twice at the same date therefore does nothing the
 * second time (E-01).
 */
export const planEscalations = (
  records: readonly ComplaintRecord[],
  asOf: string,
): EscalationAction[] => {
  const actions: EscalationAction[] = [];
  for (const record of records) {
    for (const clock of record.clocks) {
      if (clock.state !== 'confirmed' || clock.filedAt) continue;
      const urgency = classifyUrgency(remainingDays(clock, asOf));
      if (!escalating(urgency)) continue;
      const recorded = record.escalation.perClock.find((entry) => entry.clockId === clock.id);
      const previous = recorded && recorded.lastLevel !== 'none' ? (recorded.lastLevel as Urgency) : null;
      const previousIndex = previous ? severityIndex(previous) : -1;
      if (severityIndex(urgency) <= previousIndex) continue;
      const base = {
        issueKey: record.issueKey,
        clockId: clock.id,
        ruleLabel: clock.ruleLabel,
        dueDate: clock.dueDate,
        remainingDays: remainingDays(clock, asOf),
        level: urgency,
        label: ESCALATION_LABELS[urgency],
      };
      actions.push({
        ...base,
        previous,
        ...(previous && escalating(previous) ? { removeLabel: ESCALATION_LABELS[previous] } : {}),
        comment: escalationComment(base),
      });
    }
  }
  return actions.sort((left, right) => left.issueKey.localeCompare(right.issueKey));
};

/** Records that an escalation was sent, so the next run does not repeat it. */
export const markEscalated = (
  record: ComplaintRecord,
  action: EscalationAction,
  at: string,
): ComplaintRecord => {
  const perClock = record.escalation.perClock.filter((entry) => entry.clockId !== action.clockId);
  perClock.push({ clockId: action.clockId, lastLevel: action.level, lastRunAt: at });
  return { ...record, escalation: { perClock } };
};
