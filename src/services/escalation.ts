/**
 * Escalation (REQ-012): one comment and one label swap each time a confirmed clock
 * moves up a level. Planning is pure (engine/escalation.ts); this module posts to Jira
 * and records the level so the next run, or a duplicate trigger, is a no-op (E-01).
 */

import { markEscalated, planEscalations } from '../engine/escalation';
import * as jira from '../forge/jira';
import * as store from '../forge/store';
import { asRecord, BOARD_LIMIT, dateOr, guard, nowIso, ok, todayIso, type ApiResult } from './result';

/** Most escalations one run will post, so a long queue cannot blow the 25 s budget. */
const ESCALATION_BATCH = 20;

export interface EscalationRun {
  sent: { issueKey: string; clockId: string; level: string; label: string }[];
  failed: { issueKey: string; message: string }[];
  deferred: number;
}

/** Called by the hourly trigger, with no user in context, and by "Run escalation now". */
export const runEscalationNow = async (payload: unknown): Promise<ApiResult<EscalationRun>> =>
  guard(async () => {
    const asOf = dateOr(asRecord(payload).asOf, todayIso());
    const { records } = await store.listRecords(BOARD_LIMIT);
    const planned = planEscalations(records, asOf);
    const at = nowIso();
    const run: EscalationRun = { sent: [], failed: [], deferred: Math.max(0, planned.length - ESCALATION_BATCH) };

    for (const action of planned.slice(0, ESCALATION_BATCH)) {
      const record = records.find((entry) => entry.issueKey === action.issueKey);
      if (!record) continue;
      try {
        if (action.removeLabel) await jira.removeLabel(action.issueKey, action.removeLabel);
        await jira.addLabel(action.issueKey, action.label);
        await jira.addComment(action.issueKey, action.comment);
      } catch (error) {
        run.failed.push({
          issueKey: action.issueKey,
          message: error instanceof Error ? error.message : 'Jira did not accept the update.',
        });
        continue;
      }
      // Keep the in-memory copy current: one record can carry several clocks in this run.
      record.escalation = markEscalated(record, action, at).escalation;
      await store.writeRecord(record);
      await store.appendAudit(action.issueKey, {
        at,
        actor: 'system',
        action: 'ESCALATION_SENT',
        detail: { clockId: action.clockId, level: action.level, label: action.label },
      });
      run.sent.push({ issueKey: action.issueKey, clockId: action.clockId, level: action.level, label: action.label });
    }
    return ok(run);
  });
