/**
 * Forge KVS persistence. One record per issue, and an audit log split into pages
 * because a single KVS value caps at 240 KiB.
 * Confirmed against the Forge storage reference (KVS API, key and object limits).
 */

import { kvs, WhereConditions } from '@forge/kvs';
import { appendAuditEvent, type AuditAppend, type AuditEvent } from '../engine/audit';
import type { ComplaintRecord } from '../engine/types';

/** Keys follow the Forge key rule: letters, digits, `:._-#` and spaces, max 500 chars. */
const RECORD_PREFIX = 'complaint:';
const AUDIT_PREFIX = 'audit:';

/** 50 events per page keeps each value far under the 240 KiB cap. */
const AUDIT_PAGE_SIZE = 50;

const recordKey = (issueKey: string): string => `${RECORD_PREFIX}${issueKey}`;
const auditKey = (issueKey: string, page: number): string => `${AUDIT_PREFIX}${issueKey}:${page}`;

export const readRecord = async (issueKey: string): Promise<ComplaintRecord | undefined> =>
  (await kvs.get(recordKey(issueKey))) as ComplaintRecord | undefined;

export const writeRecord = async (record: ComplaintRecord): Promise<void> => {
  await kvs.set(recordKey(record.issueKey), record);
};

/** Every audit page, oldest first. Pages are read in order until one is missing. */
export const readAudit = async (issueKey: string): Promise<AuditEvent[]> => {
  const events: AuditEvent[] = [];
  for (let page = 1; ; page += 1) {
    const chunk = (await kvs.get(auditKey(issueKey, page))) as AuditEvent[] | undefined;
    if (!chunk) return events;
    events.push(...chunk);
  }
};

export const appendAudit = async (issueKey: string, draft: AuditAppend): Promise<AuditEvent> => {
  const events = await readAudit(issueKey);
  const next = appendAuditEvent(events, draft);
  const event = next[next.length - 1];
  const page = Math.ceil(next.length / AUDIT_PAGE_SIZE);
  await kvs.set(auditKey(issueKey, page), next.slice((page - 1) * AUDIT_PAGE_SIZE));
  return event;
};

/**
 * Records for the board, in key order. `kvs.query` is eventually consistent, so a
 * record created seconds ago can be missing from the board for a moment.
 */
export const listRecords = async (limit = 200): Promise<{ records: ComplaintRecord[]; truncated: boolean }> => {
  const records: ComplaintRecord[] = [];
  let cursor: string | undefined;

  do {
    const base = kvs.query().where('key', WhereConditions.beginsWith(RECORD_PREFIX)).limit(Math.min(100, limit - records.length));
    const page = await (cursor ? base.cursor(cursor) : base).getMany();
    for (const result of page.results) records.push(result.value as ComplaintRecord);
    cursor = page.nextCursor;
  } while (cursor && records.length < limit);

  return { records, truncated: Boolean(cursor) };
};
