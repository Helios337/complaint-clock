/**
 * What the panel reads: the complaint view, readiness, the audit trail and its
 * verification, the Markdown record and its comment (REQ-014), and the demo preview.
 */

import { verifyAuditChain } from '../engine/audit';
import { isIsoDate } from '../engine/dates';
import { recordMarkdown } from '../engine/markdown';
import { evaluateReadiness } from '../engine/readiness';
import type { ComplaintRecord } from '../engine/types';
import { buildView, type ComplaintView } from '../engine/view';
import { demoRecords } from '../fixtures/demo';
import * as jira from '../forge/jira';
import * as store from '../forge/store';
import { loadRecord } from './access';
import { clusterSizeOf, recomputeClocks } from './recordModel';
import { actorOf, asRecord, asText, dateOr, fail, guard, nowIso, ok, todayIso, type ApiResult, type CallerContext } from './result';

export const getComplaint = async (payload: unknown): Promise<ApiResult<{ view: ComplaintView }>> =>
  guard(async () => {
    const input = asRecord(payload);
    const loaded = await loadRecord(asText(input.issueKey));
    if (!loaded.ok) return loaded;
    const asOf = dateOr(input.asOf, todayIso());
    const clusterSize = await clusterSizeOf(loaded.data);
    return ok({ view: buildView(loaded.data, asOf, clusterSize) });
  });

export const getReadiness = async (
  payload: unknown,
): Promise<ApiResult<{ readiness: ReturnType<typeof evaluateReadiness>; advisory: string[] }>> =>
  guard(async () => {
    const input = asRecord(payload);
    const loaded = await loadRecord(asText(input.issueKey));
    if (!loaded.ok) return loaded;
    const view = buildView(loaded.data, dateOr(input.asOf, todayIso()));
    return ok({ readiness: view.readiness, advisory: view.readiness.options });
  });

export const getRecord = async (
  payload: unknown,
): Promise<ApiResult<{ record: ComplaintRecord; audit: Awaited<ReturnType<typeof store.readAudit>> }>> =>
  guard(async () => {
    const loaded = await loadRecord(asText(asRecord(payload).issueKey));
    if (!loaded.ok) return loaded;
    const audit = await store.readAudit(loaded.data.issueKey);
    return ok({ record: loaded.data, audit });
  });

export const verifyAudit = async (payload: unknown): Promise<ApiResult<ReturnType<typeof verifyAuditChain>>> =>
  guard(async () => {
    const loaded = await loadRecord(asText(asRecord(payload).issueKey));
    if (!loaded.ok) return loaded;
    return ok(verifyAuditChain(await store.readAudit(loaded.data.issueKey)));
  });

export const exportRecord = async (payload: unknown): Promise<ApiResult<{ markdown: string }>> =>
  guard(async () => {
    const input = asRecord(payload);
    const loaded = await loadRecord(asText(input.issueKey));
    if (!loaded.ok) return loaded;
    return ok({ markdown: recordMarkdown(buildView(loaded.data, dateOr(input.asOf, todayIso()))) });
  });

/** Audit actions that change what the record comment would say. */
const RECORD_CHANGING = ['FACTS_CONFIRMED', 'DETERMINATION_RUN', 'CLOCK_FILED', 'NEW_INFO', 'AWARENESS_SET'];

export const postRecordComment = async (
  payload: unknown,
  context?: CallerContext,
): Promise<ApiResult<{ posted: boolean; message: string }>> =>
  guard<{ posted: boolean; message: string }>(async () => {
    const input = asRecord(payload);
    const loaded = await loadRecord(asText(input.issueKey));
    if (!loaded.ok) return loaded;
    const record = loaded.data;
    const asOf = dateOr(input.asOf, todayIso());

    // Post once per record state: a later change earns a fresh comment, a repeat click does not.
    const audit = await store.readAudit(record.issueKey);
    const lastPost = [...audit].reverse().find((event) => event.action === 'RECORD_POSTED');
    const lastChange = [...audit].reverse().find((event) => RECORD_CHANGING.includes(event.action));
    if (lastPost && (!lastChange || lastPost.seq > lastChange.seq)) {
      return ok({ posted: false, message: 'The record has not changed since the last comment, so nothing was posted.' });
    }

    const markdown = recordMarkdown(buildView(record, asOf));
    const commentId = await jira.addComment(record.issueKey, markdown);
    await store.appendAudit(record.issueKey, {
      at: nowIso(),
      actor: actorOf(context),
      action: 'RECORD_POSTED',
      detail: { commentId, asOf },
    });
    return ok({ posted: true, message: 'The record was posted as a comment on this issue.' });
  });

/**
 * Demo only: recalculates a synthetic complaint at a proposed awareness date without
 * saving anything, so a judge can watch a clock tighten before committing a real record.
 */
export const previewAwareness = async (payload: unknown): Promise<ApiResult<{ view: ComplaintView }>> =>
  guard(async () => {
    const input = asRecord(payload);
    const issueKey = asText(input.issueKey).toUpperCase();
    const date = asText(input.date);
    if (!isIsoDate(date)) return fail('DATE_INVALID', 'The awareness date must be a calendar date.');
    if (await store.readRecord(issueKey)) {
      return fail('INVALID_INPUT', 'This issue has a real complaint record. Use the saved record instead of a preview.');
    }
    const asOf = dateOr(input.asOf, todayIso());
    // Dated from the real today, like the board, so a simulated date ages the example.
    const record = demoRecords(todayIso()).find((entry) => entry.issueKey === issueKey);
    if (!record) return fail('NOT_FOUND', `There is no synthetic complaint called ${issueKey}.`);

    record.awareness = {
      ...record.awareness,
      effectiveDate: date,
      reason: asText(input.reason, 'Preview of an earlier awareness date.'),
      sourceRef: asText(input.sourceRef, 'preview'),
      setBy: 'preview',
      setAt: asOf,
    };
    recomputeClocks(record, asOf);
    return ok({ view: buildView(record, asOf) });
  });
