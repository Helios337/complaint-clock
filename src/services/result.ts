/**
 * The result envelope and the input helpers every service shares.
 *
 * Every operation returns `{ ok: true, data }` or `{ ok: false, error }`, per
 * docs/SPEC.md §7.2, so the UI has one error shape to render.
 */

import { isIsoDate } from '../engine/dates';
import { JiraError } from '../forge/jira';

export type ApiError = { code: string; message: string };
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export const ok = <T>(data: T): ApiResult<T> => ({ ok: true, data });
export const fail = (code: string, message: string): ApiResult<never> => ({ ok: false, error: { code, message } });

export interface CallerContext {
  accountId?: string;
}

export const ISSUE_KEY = /^[A-Z][A-Z0-9_]*-\d+$/;

/** Most records the board, the at-risk list and the escalation job read in one go (SPEC §6). */
export const BOARD_LIMIT = 200;

export const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

export const asText = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback);

/** The only place the services read the clock; the engine always receives it injected. */
export const nowIso = (): string => new Date().toISOString();
export const todayIso = (): string => nowIso().slice(0, 10);

export const dateOr = (value: unknown, fallback: string): string => {
  const text = asText(value);
  return isIsoDate(text) ? text : fallback;
};

export const actorOf = (context?: CallerContext): string => asText(context?.accountId, 'unknown');

/** Turns any thrown error into the envelope, so a failure never blanks the UI. */
export const guard = async <T>(work: () => Promise<ApiResult<T>>): Promise<ApiResult<T>> => {
  try {
    return await work();
  } catch (error) {
    if (error instanceof JiraError) return fail(error.code, error.message);
    console.error('complaint-clock operation failed', error);
    return fail('INTERNAL', 'Something went wrong. Nothing was saved.');
  }
};
