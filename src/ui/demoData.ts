/**
 * Fixture access for the UI. Only used as the panel's synthetic example: the board
 * gets the same twelve complaints from the backend, which decides when to fall back
 * to them (docs/SPEC.md §7.2).
 */

import { demoRecords } from '../fixtures/demo';
import type { ComplaintRecord } from '../engine/types';

/** CC-108 (D-08) is the example record: it owns the awareness story and the tightest clock. */
export const demoPanelRecord = (asOf: string): ComplaintRecord => {
  const records = demoRecords(asOf);
  return records.find((record) => record.issueKey === 'CC-108') ?? records[0];
};
