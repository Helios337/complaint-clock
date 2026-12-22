import { describe, expect, it } from 'vitest';
import {
  classifyUrgency,
  clockUrgency,
  remainingDays,
  severityIndex,
  worstUrgency,
} from '../../src/engine/escalation';
import { makeClock } from '../../src/engine/clocks';
import { ruleById } from '../../src/engine/packs';
import type { Clock } from '../../src/engine/types';

const asOf = '2026-04-01';

const clock = (ruleId: string, basisDate: string, state: Clock['state']): Clock =>
  makeClock(ruleById(ruleId), basisDate, state);

describe('urgency', () => {
  it('U-01 classifies every boundary by absolute remaining days', () => {
    const table: [number, string][] = [
      [-1, 'breached'],
      [0, 'critical'],
      [2, 'critical'],
      [3, 'warning'],
      [5, 'warning'],
      [6, 'watch'],
      [10, 'watch'],
      [11, 'on-track'],
    ];
    for (const [remaining, expected] of table) {
      expect(classifyUrgency(remaining), `remaining ${remaining}`).toBe(expected);
    }
  });

  it('U-01 keeps a short clock critical on its last two days', () => {
    expect(classifyUrgency(2)).toBe('critical');
    expect(classifyUrgency(1)).toBe('critical');
  });

  it('measures remaining days against the injected asOf', () => {
    const c = clock('US_803_50_CALENDAR', '2026-03-02', 'confirmed');
    expect(c.dueDate).toBe('2026-04-01');
    expect(remainingDays(c, asOf)).toBe(0);
    expect(remainingDays(c, '2026-04-02')).toBe(-1);
  });

  it('U-02 ignores provisional clocks when reporting worst urgency', () => {
    const clocks = [
      clock('US_803_50_CALENDAR', '2026-03-02', 'confirmed'),
      clock('US_803_53_WORKDAY', '2026-03-01', 'provisional'),
    ];
    expect(worstUrgency(clocks, asOf)).toBe('critical');
  });

  it('U-02 reports undetermined when only provisional clocks exist', () => {
    expect(worstUrgency([clock('US_803_53_WORKDAY', '2026-03-01', 'provisional')], asOf)).toBe(
      'undetermined',
    );
  });

  it('reports filed when every confirmed clock is filed', () => {
    const filed: Clock = {
      ...clock('US_803_50_CALENDAR', '2026-03-01', 'confirmed'),
      filedAt: '2026-03-02',
    };
    expect(worstUrgency([filed], asOf)).toBe('filed');
  });

  it('reports undetermined when there are no clocks', () => {
    expect(worstUrgency([], asOf)).toBe('undetermined');
  });

  it('takes the maximum urgency, not the first clock', () => {
    const clocks = [
      clock('US_803_50_CALENDAR', '2026-03-25', 'confirmed'),
      clock('EU_87_15DAY', '2026-03-20', 'confirmed'),
    ];
    expect(worstUrgency(clocks, asOf)).toBe('warning');
  });

  it('excludes filed clocks from the maximum', () => {
    const filed: Clock = {
      ...clock('EU_87_2DAY', '2026-03-01', 'confirmed'),
      filedAt: '2026-03-02',
    };
    expect(clockUrgency(filed, asOf)).toBe('filed');
    expect(worstUrgency([filed, clock('US_803_50_CALENDAR', '2026-03-08', 'confirmed')], asOf)).toBe(
      'watch',
    );
  });

  it('orders urgency from on-track up to breached', () => {
    expect(severityIndex('on-track')).toBe(0);
    expect(severityIndex('watch')).toBe(1);
    expect(severityIndex('warning')).toBe(2);
    expect(severityIndex('critical')).toBe(3);
    expect(severityIndex('breached')).toBe(4);
  });
});
