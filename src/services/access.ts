/**
 * Who may see which complaint record (SPEC §7.2, access rule).
 *
 * Records live in app storage, which Jira permissions do not cover, so every read and
 * write of a stored record is checked against the caller's own Jira permission first.
 * A record on an issue the caller cannot browse answers exactly like a missing record,
 * so the app is not an oracle for which hidden issues are complaints.
 *
 * The scheduled escalation job has no caller and does not come through here.
 */

import type { ComplaintRecord } from '../engine/types';
import * as jira from '../forge/jira';
import * as store from '../forge/store';
import { BOARD_LIMIT, fail, ok, type ApiResult } from './result';

const notFound = (issueKey: string): ApiResult<never> => fail('NOT_FOUND', `No complaint record exists for ${issueKey}.`);

/** `CC` for `CC-108`. Issue keys are validated before they get here or come from storage. */
export const projectOf = (issueKey: string): string => issueKey.slice(0, issueKey.lastIndexOf('-'));

/** The stored record for an issue, when one exists and the caller can browse the issue. */
export const readVisibleRecord = async (issueKey: string): Promise<ComplaintRecord | undefined> => {
  if (!issueKey) return undefined;
  const record = await store.readRecord(issueKey);
  if (!record) return undefined;
  return (await jira.canBrowseIssue(issueKey)) ? record : undefined;
};

export const loadRecord = async (issueKey: string): Promise<ApiResult<ComplaintRecord>> => {
  const record = await readVisibleRecord(issueKey);
  return record ? ok(record) : notFound(issueKey);
};

/** Stored records, minus those in projects the caller cannot browse. */
export const listVisibleRecords = async (): Promise<{ records: ComplaintRecord[]; truncated: boolean; siteHasRecords: boolean }> => {
  const { records, truncated } = await store.listRecords(BOARD_LIMIT);
  if (records.length === 0) return { records, truncated, siteHasRecords: false };
  const allowed = await jira.browsableProjects(records.map((record) => projectOf(record.issueKey)));
  return {
    records: records.filter((record) => allowed.has(projectOf(record.issueKey))),
    truncated,
    siteHasRecords: true,
  };
};
