import { describe, expect, it } from 'vitest';
import { addCalendarDays } from '../../src/engine/dates';
import {
  ESCALATION_LABELS,
  markEscalated,
  planEscalations, escalationComment } from '../../src/engine/escalation';
import { demoRecords } from '../../src/fixtures/demo';

const AS_OF = '2026-06-17';
const at = (days: number) => addCalendarDays(AS_OF, days);

describe('escalation planning (REQ-012)', () => {
  it('escalates only on a level change, so a second run is a no-op (E-01)', () => {
    const records = demoRecords(AS_OF);
    const first = planEscalations(records, at(10));
    const forCc104 = first.filter((action) => action.issueKey === 'CC-104');
    expect(forCc104).toHaveLength(1);
    expect(forCc104[0].level).toBe('critical');
    expect(forCc104[0].previous).toBeNull();

    const applied = records.map((record) =>
      forCc104
        .filter((action) => action.issueKey === record.issueKey)
        .reduce((updated, action) => markEscalated(updated, action, at(10)), record),
    );
    expect(planEscalations(applied, at(10)).filter((a) => a.issueKey === 'CC-104')).toHaveLength(0);
  });

  it('walks D-04 from watch to warning to critical to breached, one step at a time', () => {
    let records = demoRecords(AS_OF);
    const seen: string[] = [];
    for (const offset of [0, 5, 10, 20]) {
      const actions = planEscalations(records, at(offset)).filter((a) => a.issueKey === 'CC-104');
      for (const action of actions) {
        seen.push(action.level);
        records = records.map((record) => (record.issueKey === 'CC-104' ? markEscalated(record, action, at(offset)) : record));
      }
    }
    expect(seen).toEqual(['watch', 'warning', 'critical', 'breached']);
  });

  it('removes the previous label so a promotion does not leave two badges', () => {
    const records = demoRecords(AS_OF);
    const watch = planEscalations(records, AS_OF).find((a) => a.issueKey === 'CC-104')!;
    const applied = records.map((record) => (record.issueKey === 'CC-104' ? markEscalated(record, watch, AS_OF) : record));
    const warning = planEscalations(applied, at(5)).find((a) => a.issueKey === 'CC-104')!;
    expect(watch.label).toBe('cc-watch');
    expect(watch.removeLabel).toBeUndefined();
    expect(warning.label).toBe('cc-warning');
    expect(warning.removeLabel).toBe('cc-watch');
  });

  it('never escalates on a provisional clock or a filed clock', () => {
    const records = demoRecords(AS_OF);
    const provisional = records.map((record) => ({
      ...record,
      clocks: record.clocks.map((clock) => ({ ...clock, state: 'provisional' as const })),
    }));
    expect(planEscalations(provisional, at(30))).toHaveLength(0);

    const filed = records.map((record) => ({
      ...record,
      clocks: record.clocks.map((clock) => ({ ...clock, filedAt: AS_OF })),
    }));
    expect(planEscalations(filed, at(30))).toHaveLength(0);
  });

  it('leaves a comfortable clock alone', () => {
    const actions = planEscalations(demoRecords(AS_OF), AS_OF).filter((a) => a.issueKey === 'CC-107');
    expect(actions).toHaveLength(0);
  });

  it('writes a comment naming the rule, the deadline and the safety line', () => {
    const action = planEscalations(demoRecords(AS_OF), at(20)).find((entry) => entry.issueKey === 'CC-104')!;
    expect(action.comment).toContain(action.ruleLabel);
    expect(action.comment).toContain(action.dueDate);
    expect(action.comment).toContain('10 days overdue');
    expect(action.comment).toContain('Decision support - requires human review and approval.');
  });

  it('has a label for every escalating level', () => {
    expect(ESCALATION_LABELS).toEqual({
      watch: 'cc-watch',
      warning: 'cc-warning',
      critical: 'cc-critical',
      breached: 'cc-breached',
    });
  });
});

describe('escalation comment wording', () => {
  const comment = (remainingDays: number): string =>
    escalationComment({
      issueKey: 'CC-1',
      clockId: 'US:US_803_53_WORKDAY',
      ruleLabel: '5-day report',
      dueDate: '2026-12-21',
      remainingDays,
      level: remainingDays < 0 ? 'breached' : 'critical',
      label: 'cc-breached',
    });

  it('counts one day in the singular and more in the plural', () => {
    expect(comment(-1)).toContain('- 1 day overdue (');
    expect(comment(-2)).toContain('- 2 days overdue (');
    expect(comment(1)).toContain('- 1 day left (');
    expect(comment(2)).toContain('- 2 days left (');
    expect(comment(0)).toContain('- due today (');
  });
});
