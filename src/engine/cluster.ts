/**
 * Repeat-failure clustering (REQ-011). Same model, same lot, same failure mode
 * inside a 90-day window means someone should look at remedial action, not at one
 * complaint at a time.
 */

import { diffCalendarDays } from './dates';
import type { ComplaintRecord } from './types';

export const CLUSTER_WINDOW_DAYS = 90;

export interface Cluster {
  model: string;
  lot: string;
  failureMode: string;
  issueKeys: string[];
  spanDays: number;
}

type RecordLike = Pick<ComplaintRecord, 'issueKey' | 'intake' | 'facts' | 'clocks'>;

const factText = (record: RecordLike, name: string): string => {
  const value = record.facts.find((entry) => entry.fact === name)?.value;
  return typeof value === 'string' ? value.trim() : '';
};

const basisOf = (record: RecordLike): string =>
  record.clocks[0]?.basisDate ?? '';

export const clusterKeyOf = (record: RecordLike): string | undefined => {
  const model = record.intake.model.trim();
  const lot = record.intake.lot.trim();
  const failureMode = factText(record, 'failure_mode');
  if (!model || !lot || !failureMode) return undefined;
  return `${model}|${lot}|${failureMode}`;
};

/**
 * Clusters of two or more complaints sharing model, lot and failure mode inside the
 * window. Records whose dates straddle the window are dropped from the cluster
 * rather than split into a second one; upgrade to windowed splitting if a lot ever
 * runs longer than the window.
 */
export const findClusters = (records: readonly RecordLike[]): Cluster[] => {
  const groups = new Map<string, RecordLike[]>();
  for (const record of records) {
    const key = clusterKeyOf(record);
    if (!key) continue;
    const group = groups.get(key);
    if (group) group.push(record);
    else groups.set(key, [record]);
  }

  const clusters: Cluster[] = [];
  for (const [key, group] of groups) {
    if (group.length < 2) continue;
    const dates = group.map(basisOf).filter((date) => date !== '').sort();
    if (dates.length < 2) continue;
    const spanDays = diffCalendarDays(dates[0], dates[dates.length - 1]);
    if (spanDays > CLUSTER_WINDOW_DAYS) continue;
    const [model, lot, failureMode] = key.split('|');
    clusters.push({
      model,
      lot,
      failureMode,
      issueKeys: group.map((record) => record.issueKey).sort(),
      spanDays,
    });
  }
  return clusters.sort((a, b) => b.issueKeys.length - a.issueKeys.length || a.lot.localeCompare(b.lot));
};

/** Cluster size per issue key, for badges. Unclustered issues are absent. */
export const clusterSizes = (records: readonly RecordLike[]): Map<string, number> => {
  const sizes = new Map<string, number>();
  for (const cluster of findClusters(records)) {
    for (const issueKey of cluster.issueKeys) sizes.set(issueKey, cluster.issueKeys.length);
  }
  return sizes;
};
