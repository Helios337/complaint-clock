/**
 * Helpers that shape a stored complaint record: text sources from Jira, provisional
 * clocks, and recomputing clocks after the awareness date or new information changes.
 */

import { clusterKeyOf, clusterSizes } from '../engine/cluster';
import { makeClock } from '../engine/clocks';
import { evaluateDecision, type Decision } from '../engine/decision';
import type { FactSource } from '../engine/facts';
import { conservativeRule } from '../engine/packs';
import type { Clock, ComplaintRecord, Jurisdiction } from '../engine/types';
import * as jira from '../forge/jira';
import * as store from '../forge/store';
import { BOARD_LIMIT } from './result';

/** Issue summary plus every comment, as text sources for awareness and facts. */
export const sourcesFor = async (issueKey: string): Promise<FactSource[]> => {
  const [issue, comments] = await Promise.all([jira.fetchIssue(issueKey), jira.fetchComments(issueKey)]);
  return [
    { ref: 'description', text: `${issue.summary}\n${issue.description}` },
    ...comments.map((comment) => ({ ref: `comment-${comment.id}`, text: comment.body })),
  ];
};

export const provisionalClocks = (jurisdictions: readonly Jurisdiction[], basisDate: string): Clock[] =>
  jurisdictions.map((jurisdiction) => makeClock(conservativeRule(jurisdiction), basisDate, 'provisional'));

/** Filing state survives a recomputation even when the winning rule changes. */
export const withFilings = (clocks: readonly Clock[], previous: readonly Clock[]): Clock[] =>
  clocks.map((clock) => {
    const before = previous.find((entry) => entry.id === clock.id);
    if (!before?.filedAt) return clock;
    return { ...clock, filedAt: before.filedAt, filingReference: before.filingReference };
  });

const latestNewInfo = (record: ComplaintRecord): string | undefined =>
  record.newInformation.map((event) => event.date).sort().at(-1);

/** Runs the rule packs over the record's confirmed facts and awareness basis. */
export const decide = (record: ComplaintRecord): Decision => {
  const newInformationDate = latestNewInfo(record);
  return evaluateDecision({
    jurisdictions: record.intake.jurisdictions,
    facts: record.facts,
    awarenessDate: record.awareness.effectiveDate,
    ...(newInformationDate ? { newInformationDate } : {}),
  });
};

/** Stores a decision on the record: live clocks, determination and trace. */
export const applyDecision = (record: ComplaintRecord, decision: Decision, at: string, ranBy: string): void => {
  record.clocks = withFilings(decision.clocks, record.clocks);
  record.determination = {
    ranAt: at,
    ranBy,
    outcome: decision.outcome,
    reportable: decision.reportable,
    clocks: record.clocks,
    trace: decision.trace,
  };
};

/**
 * Recomputes the live clocks after the basis changed. Before a determination the clocks
 * stay provisional; after one, the determination re-runs on the same confirmed facts.
 */
export const recomputeClocks = (record: ComplaintRecord, at: string): void => {
  if (!record.determination.ranAt) {
    record.clocks = withFilings(provisionalClocks(record.intake.jurisdictions, record.awareness.effectiveDate), record.clocks);
    return;
  }
  applyDecision(record, decide(record), at, record.determination.ranBy);
};

/**
 * Size of this record's repeat-failure cluster (REQ-011), using the same 90-day rule
 * as the board so the panel and the board never disagree.
 */
export const clusterSizeOf = async (record: ComplaintRecord): Promise<number> => {
  if (!clusterKeyOf(record)) return 1;
  const { records } = await store.listRecords(BOARD_LIMIT);
  const others = records.filter((entry) => entry.issueKey !== record.issueKey);
  return clusterSizes([record, ...others]).get(record.issueKey) ?? 1;
};
