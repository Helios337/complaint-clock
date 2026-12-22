import { describe, expect, it } from 'vitest';
import { demoIssueKeys, demoRecords } from '../../src/fixtures/demo';
import { clockUrgency, remainingDays, worstUrgency } from '../../src/engine/escalation';
import type { BoardUrgency } from '../../src/engine/types';

/** A Wednesday: D-08's workday clock only lands on remaining 1 from a midweek asOf. */
const asOf = '2026-06-17';

const rows = demoRecords(asOf);

const remaining = (issueKey: string): number => {
  const record = rows.find((r) => r.issueKey === issueKey);
  if (!record) throw new Error(`no fixture ${issueKey}`);
  return remainingDays(record.clocks[0], asOf);
};

const boardUrgency = (issueKey: string): BoardUrgency => {
  const record = rows.find((r) => r.issueKey === issueKey);
  if (!record) throw new Error(`no fixture ${issueKey}`);
  return worstUrgency(record.clocks, asOf);
};

describe('demo dataset', () => {
  it('has twelve complaints in order', () => {
    expect(rows).toHaveLength(12);
    expect(rows.map((r) => r.issueKey)).toEqual(demoIssueKeys());
    expect(demoIssueKeys()[0]).toBe('CC-101');
    expect(demoIssueKeys()[11]).toBe('CC-112');
    expect(rows.every((r) => r.demo)).toBe(true);
  });

  it('matches the SPEC §9 remaining days and urgency table', () => {
    const table: [string, number, BoardUrgency][] = [
      ['CC-101', -10, 'breached'],
      ['CC-102', 2, 'critical'],
      ['CC-103', -30, 'filed'],
      ['CC-104', 10, 'watch'],
      ['CC-105', 8, 'watch'],
      ['CC-106', 4, 'warning'],
      ['CC-107', 20, 'on-track'],
      ['CC-108', 1, 'critical'],
      ['CC-109', 4, 'warning'],
      ['CC-110', 12, 'on-track'],
      ['CC-111', 2, 'critical'],
      ['CC-112', -20, 'breached'],
    ];
    for (const [key, days, urgency] of table) {
      expect(remaining(key), `${key} remaining`).toBe(days);
      expect(boardUrgency(key), `${key} urgency`).toBe(urgency);
    }
  });

  it('uses the rule named in SPEC §9 for every row', () => {
    expect(rows.map((r) => r.clocks[0].ruleId)).toEqual([
      'US_803_50_CALENDAR',
      'US_803_50_CALENDAR',
      'US_803_50_CALENDAR',
      'US_803_50_CALENDAR',
      'US_803_50_CALENDAR',
      'EU_87_15DAY',
      'US_803_50_CALENDAR',
      'US_803_53_WORKDAY',
      'US_803_50_CALENDAR',
      'EU_87_15DAY',
      'US_803_50_CALENDAR',
      'US_803_50_CALENDAR',
    ]);
  });

  it('produces the board tile counts', () => {
    const counts = rows.reduce<Record<string, number>>((acc, record) => {
      const urgency = worstUrgency(record.clocks, asOf);
      acc[urgency] = (acc[urgency] ?? 0) + 1;
      return acc;
    }, {});
    expect(counts).toEqual({
      breached: 2,
      critical: 3,
      warning: 2,
      watch: 2,
      'on-track': 2,
      filed: 1,
    });
  });

  it('files CC-103 and leaves it out of the live urgency', () => {
    const filed = rows[2];
    expect(filed.clocks[0].filedAt).toBeDefined();
    expect(clockUrgency(filed.clocks[0], asOf)).toBe('filed');
    expect(filed.filings).toHaveLength(1);
  });

  it('gives CC-112 open readiness gaps', () => {
    const blocked = rows[11];
    const open = blocked.readiness.items.filter((item) => !item.done).map((item) => item.id);
    expect(open).toEqual(['investigation', 'risk-assessment', 'report-draft']);
    expect(rows[0].readiness.items.every((item) => item.done)).toBe(true);
  });

  it('gives CC-108 an earlier awareness candidate the claimed date ignored', () => {
    const record = rows[7];
    expect(record.evidence).toHaveLength(1);
    const [candidate] = record.evidence;
    expect(candidate.recommended).toBe(true);
    expect(candidate.date).toBe('2026-05-30');
    expect(record.awareness.claimedDate).toBe('2026-06-11');
    expect(candidate.quote).toContain(candidate.date);
    // The clock the record shows counts from the claimed date, not the candidate.
    expect(record.clocks[0].basisDate).toBe('2026-06-11');
    // Accepting the candidate moves the due date to 2026-06-06, 11 days breached.
    expect(remainingDays({ dueDate: '2026-06-06' }, asOf)).toBe(-11);
  });

  it('clusters only matching model, lot and failure mode', () => {
    const value = (r: (typeof rows)[number], name: 'failure_mode' | 'model') =>
      name === 'model'
        ? r.intake.model
        : String(r.facts.find((f) => f.fact === 'failure_mode')?.value ?? '');
    const cardioline = rows.filter(
      (r) =>
        value(r, 'model') === 'CX-2' &&
        r.intake.lot === 'LOT-2026-0815' &&
        value(r, 'failure_mode') === 'battery will not hold charge',
    );
    const infuline = rows.filter((r) => r.intake.model === 'IL-40');
    expect(cardioline.map((r) => r.issueKey)).toEqual(['CC-105', 'CC-109', 'CC-111']);
    // Same model, different lots: the model alone must not cluster.
    expect(infuline.map((r) => r.intake.lot)).toEqual([
      'LOT-2026-0601',
      'LOT-2026-0702',
      'LOT-2026-0930',
    ]);
  });
});
