import { describe, expect, it } from 'vitest';
import { clusterSizes, findClusters } from '../../src/engine/cluster';
import { addCalendarDays } from '../../src/engine/dates';
import { demoRecords } from '../../src/fixtures/demo';

const asOf = '2026-06-17';
const records = demoRecords(asOf);

describe('cluster', () => {
  it('C-01 groups the three CardioLine complaints on the same lot', () => {
    const [largest] = findClusters(records);
    expect(largest.model).toBe('CX-2');
    expect(largest.lot).toBe('LOT-2026-0815');
    expect(largest.failureMode).toBe('battery will not hold charge');
    expect(largest.issueKeys).toEqual(['CC-105', 'CC-109', 'CC-111']);
    expect(largest.spanDays).toBe(6);
  });

  it('C-01 finds the two GlucoRead reading-drift complaints on lot 0311', () => {
    const gluco = findClusters(records).find((cluster) => cluster.model === 'GR-9');
    expect(gluco?.issueKeys).toEqual(['CC-103', 'CC-112']);
    expect(gluco?.spanDays).toBe(10);
  });

  it('C-01 does not cluster on the model alone', () => {
    const clustered = new Set(findClusters(records).flatMap((cluster) => cluster.issueKeys));
    // Same model as CC-101, different lots and no shared failure mode on the lot.
    for (const issueKey of ['CC-101', 'CC-102', 'CC-110']) {
      expect(clustered.has(issueKey), issueKey).toBe(false);
    }
  });

  it('reports a cluster size per issue key and nothing for singletons', () => {
    const sizes = clusterSizes(records);
    expect(sizes.get('CC-105')).toBe(3);
    expect(sizes.get('CC-111')).toBe(3);
    expect(sizes.get('CC-103')).toBe(2);
    expect(sizes.has('CC-101')).toBe(false);
    expect(sizes.size).toBe(5);
  });

  it('drops a group whose dates fall outside the 90-day window', () => {
    const spread = records.map((record) =>
      record.issueKey === 'CC-111'
        ? {
            ...record,
            clocks: record.clocks.map((clock) => ({
              ...clock,
              basisDate: addCalendarDays(clock.basisDate, -120),
            })),
          }
        : record,
    );
    const cardio = findClusters(spread).find((cluster) => cluster.lot === 'LOT-2026-0815');
    expect(cardio).toBeUndefined();
  });

  it('ignores complaints without a failure mode fact', () => {
    const stripped = records.map((record) => ({
      ...record,
      facts: record.facts.filter((entry) => entry.fact !== 'failure_mode'),
    }));
    expect(findClusters(stripped)).toEqual([]);
  });
});
