/**
 * Rovo actions (REQ-015), also exposed as MCP tools through the rovo:mcp module.
 *
 * Each answer is small, model-readable JSON, never an error: a chat agent reads words
 * better than it handles failures. Live records pass the same Jira permission check as
 * the panel; the synthetic dataset answers only when the site has no records (REQ-016).
 */

import { ruleById } from '../engine/packs';
import { gapDetail } from '../engine/readiness';
import type { ComplaintRecord } from '../engine/types';
import { buildView, type ClockView } from '../engine/view';
import { demoRecords } from '../fixtures/demo';
import * as store from '../forge/store';
import { readVisibleRecord } from './access';
import { portfolio } from './board';
import { asRecord, asText, dateOr, guard, ok, todayIso, type ApiResult } from './result';

/** Most complaints the at-risk list returns, so the payload stays under 8 KB (SPEC §6). */
const AT_RISK_LIMIT = 15;
const AT_RISK_URGENCIES = ['warning', 'critical', 'breached'];

const DEMO_NOTE = 'Synthetic demo data, not a real complaint. Say so in the answer.';

const answer = (data: object): ApiResult<unknown> => ok<unknown>(data);

/** In words, because a model left to infer the day type gets the deadline basis wrong. */
const windowOf = (clock: ClockView): string => {
  const { days, dayType } = ruleById(clock.ruleId);
  return dayType === 'workday'
    ? `${days} work days (weekends and US federal holidays do not count)`
    : `${days} calendar days`;
};

const findRecord = async (issueKey: string): Promise<{ record: ComplaintRecord; demo: boolean } | undefined> => {
  const live = await readVisibleRecord(issueKey);
  if (live) return { record: live, demo: false };
  // Synthetic answers only on a site with no records, exactly like the board.
  const { records } = await store.listRecords(1);
  if (records.length > 0) return undefined;
  // Dated from the real today, like the board; `asOf` only moves the view.
  const match = demoRecords(todayIso()).find((entry) => entry.issueKey === issueKey);
  return match ? { record: match, demo: true } : undefined;
};

const clockLine = (clock: ClockView) => ({
  rule: clock.ruleLabel,
  citation: clock.citation,
  window: windowOf(clock),
  basis: clock.basisDate,
  due: clock.dueDate,
  remainingDays: clock.remainingDays,
  urgency: clock.urgency,
  state: clock.state,
  filed: clock.filedAt ?? null,
});

const noRecord = (issueKey: string | undefined): string =>
  issueKey
    ? `No complaint record exists for ${issueKey}. Open the Complaint Clock panel on that issue and choose Start complaint record.`
    : 'Name a Jira issue whose complaint record you want to inspect.';

/** Shared shape of the three per-issue actions: parse, find, then describe the view. */
const perIssue = (describe: (view: ReturnType<typeof buildView>, demo: boolean, asOf: string) => object) =>
  async (payload: unknown): Promise<ApiResult<unknown>> =>
    guard(async () => {
      const input = asRecord(payload);
      const issueKey = asText(input.issueKey).trim().toUpperCase();
      const asOf = dateOr(input.asOf, todayIso());
      if (!issueKey) return answer({ note: noRecord(undefined) });
      const found = await findRecord(issueKey);
      if (!found) return answer({ note: noRecord(issueKey), asOf });
      return answer({
        issueKey,
        demo: found.demo,
        ...(found.demo ? { dataNote: DEMO_NOTE } : {}),
        ...describe(buildView(found.record, asOf), found.demo, asOf),
      });
    });

export const rovoGetComplaintClock = perIssue((view, _demo, asOf) => ({
  asOf,
  worstUrgency: view.worstUrgency,
  awareness: { effectiveDate: view.awareness.effectiveDate, source: view.awareness.sourceRef },
  determination: view.determination
    ? { outcome: view.determination.outcome, reportable: view.determination.reportable, stale: view.determination.stale }
    : 'not run yet',
  clocks: view.clocks.map(clockLine),
}));

export const rovoGetBlockingGaps = perIssue((view) => ({
  nextDue: view.nextDueDate ?? null,
  remainingDays: view.nextRemainingDays ?? null,
  complete: view.readiness.complete,
  gaps: view.readiness.gaps.map(gapDetail),
  optionsToConsider: view.readiness.options,
}));

export const rovoGetComplaintRecord = perIssue((view) => ({
  summary: view.summary,
  product: view.product,
  model: view.model,
  lot: view.lot,
  jurisdictions: view.jurisdictions,
  awareness: view.awareness,
  facts: view.facts.map((fact) => ({ fact: fact.fact, value: fact.value, quote: fact.quote })),
  determination: view.determination
    ? {
        outcome: view.determination.outcome,
        reportable: view.determination.reportable,
        ranAt: view.determination.ranAt,
        stale: view.determination.stale,
      }
    : 'not run yet',
  filings: view.clocks
    .filter((clock) => clock.filedAt)
    .map((clock) => ({ rule: clock.ruleLabel, filedAt: clock.filedAt ?? null, reference: clock.filingReference ?? null })),
}));

export const rovoListClocksAtRisk = async (payload: unknown): Promise<ApiResult<unknown>> =>
  guard(async () => {
    const input = asRecord(payload);
    const asOf = dateOr(input.asOf, todayIso());
    const horizon = Number.parseInt(asText(input.horizonDays) || asText(input.withinDays) || '7', 10);
    const horizonDays = Number.isFinite(horizon) && horizon > 0 ? Math.min(horizon, 365) : 7;

    const { views, demo } = await portfolio(asOf);
    const atRisk = views.filter(
      (view) =>
        AT_RISK_URGENCIES.includes(view.worstUrgency) &&
        view.nextRemainingDays !== undefined &&
        view.nextRemainingDays <= horizonDays,
    );
    return answer({
      asOf,
      horizonDays,
      demo,
      ...(demo ? { dataNote: DEMO_NOTE } : {}),
      total: atRisk.length,
      complaints: atRisk.slice(0, AT_RISK_LIMIT).map((view) => {
        const next = view.clocks.find((clock) => clock.urgency !== 'filed' && clock.dueDate === view.nextDueDate);
        return {
          issueKey: view.issueKey,
          product: view.product,
          lot: view.lot,
          worstUrgency: view.worstUrgency,
          nextDue: view.nextDueDate ?? null,
          remainingDays: view.nextRemainingDays ?? null,
          ...(next ? { citation: next.citation, window: windowOf(next) } : {}),
          openReadinessGaps: view.readiness.gaps.length,
        };
      }),
      truncated: atRisk.length > AT_RISK_LIMIT,
    });
  });
