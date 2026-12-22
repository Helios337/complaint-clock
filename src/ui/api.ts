/**
 * The only place the UI talks to the backend. Every operation returns the
 * `{ ok, data | error }` shape of docs/SPEC.md §7.2, so one error renderer covers
 * every screen.
 */

import { invoke } from '@forge/bridge';
import { addCalendarDays } from '../engine/dates';
import type { ApiError, ApiResult } from '../services';

export type { ApiError, ApiResult };

export const call = async <T>(
  operation: string,
  payload: Record<string, unknown>,
): Promise<ApiResult<T>> => {
  try {
    const result = (await invoke(operation, payload)) as ApiResult<T> | undefined;
    if (!result || typeof result !== 'object' || !('ok' in result)) {
      return { ok: false, error: { code: 'INTERNAL', message: 'The app backend returned no result.' } };
    }
    return result;
  } catch (error) {
    return {
      ok: false,
      error: {
        code: 'INTERNAL',
        message: error instanceof Error ? error.message : 'The app backend could not be reached.',
      },
    };
  }
};

export const todayIso = (): string => new Date().toISOString().slice(0, 10);

/** Simulated-date steps in days from today. 0 is the real date. */
export const AS_OF_STEPS = [0, 5, 10, 20] as const;

export const asOfFromOffset = (offset: number): string => addCalendarDays(todayIso(), offset);
