/**
 * The board (REQ-010): every complaint the reader may see, sorted worst first, with
 * summary tiles and repeat-failure counts. Falls back to the synthetic dataset only
 * when the site has no records at all (REQ-016).
 */

import { clusterSizes } from '../engine/cluster';
import type { ComplaintRecord } from '../engine/types';
import { buildView, sortViews, summarize, type BoardTiles, type ComplaintView } from '../engine/view';
import { demoRecords } from '../fixtures/demo';
import { listVisibleRecords } from './access';
import { asRecord, dateOr, guard, ok, todayIso, type ApiResult } from './result';

export interface Portfolio {
  /** Views sorted by worst urgency, then days remaining. */
  views: ComplaintView[];
  truncated: boolean;
  /** True when the site has no records and the synthetic dataset is shown instead. */
  demo: boolean;
}

/**
 * The records the reader may see, as views at `asOf`. Shared by the board and the
 * Rovo at-risk list so the two can never disagree.
 */
export const portfolio = async (asOf: string): Promise<Portfolio> => {
  const { records, truncated, siteHasRecords } = await listVisibleRecords();
  // Synthetic complaints are dated from the real today; `asOf` only moves the view, so
  // simulating a later date ages their clocks exactly as it would a live record's.
  const source: ComplaintRecord[] = siteHasRecords ? records : demoRecords(todayIso());
  const sizes = clusterSizes(source);
  // clusterSizes is keyed by issue key; unclustered complaints are absent and count as 1.
  const views = sortViews(source.map((record) => buildView(record, asOf, sizes.get(record.issueKey) ?? 1)));
  return { views, truncated, demo: !siteHasRecords };
};

export const getBoard = async (
  payload: unknown,
): Promise<ApiResult<{ complaints: ComplaintView[]; tiles: BoardTiles; truncated: boolean; demo: boolean }>> =>
  guard(async () => {
    const { views, truncated, demo } = await portfolio(dateOr(asRecord(payload).asOf, todayIso()));
    return ok({ complaints: views, tiles: summarize(views), truncated, demo });
  });
