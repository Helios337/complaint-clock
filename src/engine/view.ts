/**
 * The read model every surface shares: the panel, the board and the Rovo actions.
 * Pure calculation over a stored record at a caller-supplied `asOf`, so time travel
 * and tests need no clock.
 */

import { clusterKeyOf } from './cluster';
import { diffCalendarDays } from './dates';
import { clockUrgency, remainingDays, worstUrgency } from './escalation';
import { evaluateReadiness, type ReadinessReport } from './readiness';
import type {
  AwarenessCandidate,
  BoardUrgency,
  Clock,
  ComplaintRecord,
  ConfirmedFact,
  DeterminationOutcome,
  FactSuggestion,
  Jurisdiction,
  TraceEntry,
  Urgency,
} from './types';

export interface ClockView extends Clock {
  remainingDays: number;
  urgency: Urgency | 'filed';
  /** Fraction of the window already spent, clamped to 0..1. */
  progress: number;
}

export interface DeterminationView {
  ranAt: string;
  ranBy: string;
  outcome: DeterminationOutcome;
  reportable: boolean;
  trace: TraceEntry[];
  /** A fact confirmed after the run means the determination is out of date. */
  stale: boolean;
}

export interface ComplaintView {
  issueKey: string;
  demo: boolean;
  createdAt: string;
  createdBy: string;
  summary: string;
  product: string;
  model: string;
  lot: string;
  reportedBy: string;
  countryOfIncident: string;
  patientImpact: string;
  jurisdictions: Jurisdiction[];
  awareness: {
    claimedDate: string;
    effectiveDate: string;
    reason: string;
    sourceRef: string;
    setBy: string;
  };
  /** Earlier awareness dates read from the issue text, earliest first. */
  evidence: AwarenessCandidate[];
  earliestCandidate?: AwarenessCandidate;
  worstUrgency: BoardUrgency;
  nextDueDate?: string;
  nextRemainingDays?: number;
  clocks: ClockView[];
  filedClocks: number;
  openClocks: number;
  facts: ConfirmedFact[];
  suggestions: FactSuggestion[];
  determination?: DeterminationView;
  readiness: ReadinessReport;
  /** Expected close of the manufacturer investigation, when someone recorded one. */
  investigationEta?: string;
  clusterKey?: string;
  clusterSize: number;
}

export interface BoardTiles {
  total: number;
  breached: number;
  critical: number;
  warning: number;
  watch: number;
  onTrack: number;
  undetermined: number;
  filed: number;
}

const progressOf = (clock: Clock, asOf: string): number => {
  const total = diffCalendarDays(clock.basisDate, clock.dueDate);
  if (total <= 0) return 1;
  const elapsed = diffCalendarDays(clock.basisDate, asOf);
  return Math.min(1, Math.max(0, elapsed / total));
};

const viewOfClock = (clock: Clock, asOf: string): ClockView => ({
  ...clock,
  remainingDays: remainingDays(clock, asOf),
  urgency: clockUrgency(clock, asOf),
  progress: progressOf(clock, asOf),
});

const earliestLive = (clocks: readonly ClockView[]): ClockView | undefined =>
  [...clocks]
    .filter((clock) => clock.urgency !== 'filed')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.ruleId.localeCompare(b.ruleId))[0];

const determinationOf = (record: ComplaintRecord): DeterminationView | undefined => {
  if (!record.determination.ranAt) return undefined;
  const ranAt = record.determination.ranAt;
  return {
    ranAt,
    ranBy: record.determination.ranBy,
    outcome: record.determination.outcome,
    reportable: record.determination.reportable,
    trace: record.determination.trace,
    stale: record.facts.some((fact) => fact.confirmedAt > ranAt),
  };
};

export const buildView = (record: ComplaintRecord, asOf: string, clusterSize = 1): ComplaintView => {
  const clocks = record.clocks.map((clock) => viewOfClock(clock, asOf));
  const next = earliestLive(clocks);
  const determination = determinationOf(record);

  return {
    issueKey: record.issueKey,
    demo: record.demo,
    createdAt: record.createdAt,
    createdBy: record.createdBy,
    summary: record.intake.summary,
    product: record.intake.product,
    model: record.intake.model,
    lot: record.intake.lot,
    reportedBy: record.intake.reportedBy,
    countryOfIncident: record.intake.countryOfIncident,
    patientImpact: record.intake.patientImpact,
    jurisdictions: [...record.intake.jurisdictions],
    awareness: {
      claimedDate: record.awareness.claimedDate,
      effectiveDate: record.awareness.effectiveDate,
      reason: record.awareness.reason,
      sourceRef: record.awareness.sourceRef,
      setBy: record.awareness.setBy,
    },
    evidence: [...record.evidence],
    earliestCandidate: record.evidence[0],
    worstUrgency: worstUrgency(record.clocks, asOf),
    ...(next ? { nextDueDate: next.dueDate, nextRemainingDays: next.remainingDays } : {}),
    clocks,
    filedClocks: clocks.filter((clock) => clock.urgency === 'filed').length,
    openClocks: clocks.filter((clock) => clock.urgency !== 'filed').length,
    facts: [...record.facts],
    suggestions: [...record.suggestions],
    ...(determination ? { determination } : {}),
    readiness: evaluateReadiness(record.readiness, next?.dueDate),
    ...(record.readiness.investigationEta ? { investigationEta: record.readiness.investigationEta } : {}),
    ...(clusterKeyOf(record) ? { clusterKey: clusterKeyOf(record) as string } : {}),
    clusterSize,
  };
};

/** Board ordering: worst urgency first, then the clock that runs out soonest. */
const BOARD_RANK: Record<BoardUrgency, number> = {
  breached: 5,
  critical: 4,
  warning: 3,
  watch: 2,
  'on-track': 1,
  undetermined: 0,
  filed: -1,
};

export const sortViews = (views: readonly ComplaintView[]): ComplaintView[] =>
  [...views].sort(
    (a, b) =>
      BOARD_RANK[b.worstUrgency] - BOARD_RANK[a.worstUrgency] ||
      (a.nextRemainingDays ?? Number.MAX_SAFE_INTEGER) - (b.nextRemainingDays ?? Number.MAX_SAFE_INTEGER) ||
      a.issueKey.localeCompare(b.issueKey),
  );

export const summarize = (views: readonly ComplaintView[]): BoardTiles => {
  const tiles: BoardTiles = {
    total: views.length,
    breached: 0,
    critical: 0,
    warning: 0,
    watch: 0,
    onTrack: 0,
    undetermined: 0,
    filed: 0,
  };
  for (const view of views) {
    if (view.worstUrgency === 'on-track') tiles.onTrack += 1;
    else tiles[view.worstUrgency] += 1;
  }
  return tiles;
};

/** Ascending severity, for callers that want the numeric rank. */
export const urgencyRank = (urgency: BoardUrgency): number => BOARD_RANK[urgency];
