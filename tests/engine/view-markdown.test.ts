import { describe, expect, it } from 'vitest';
import { demoRecords } from '../../src/fixtures/demo';
import { recordMarkdown } from '../../src/engine/markdown';
import { buildView, sortViews, summarize } from '../../src/engine/view';
import type { ComplaintRecord } from '../../src/engine/types';

const asOf = '2026-06-17';
const records = demoRecords(asOf);

const viewFor = (issueKey: string) => {
  const record = records.find((entry) => entry.issueKey === issueKey);
  if (!record) throw new Error(`no fixture ${issueKey}`);
  return buildView(record, asOf);
};

describe('complaint view', () => {
  it('carries the worst urgency and the clock that runs out first', () => {
    const view = viewFor('CC-102');
    expect(view.worstUrgency).toBe('critical');
    expect(view.nextDueDate).toBe(view.clocks[0].dueDate);
    expect(view.nextRemainingDays).toBe(2);
    expect(view.openClocks).toBe(1);
    expect(view.filedClocks).toBe(0);
  });

  it('reports filed when every confirmed clock is filed', () => {
    const view = viewFor('CC-103');
    expect(view.worstUrgency).toBe('filed');
    expect(view.filedClocks).toBe(1);
    expect(view.openClocks).toBe(0);
    expect(view.nextDueDate).toBeUndefined();
  });

  it('reports undetermined while every clock is provisional', () => {
    const base = records[0];
    const provisional: ComplaintRecord = {
      ...base,
      clocks: base.clocks.map((clock) => ({ ...clock, state: 'provisional', filedAt: undefined })),
      determination: { ...base.determination, ranAt: '' },
    };
    expect(buildView(provisional, asOf).worstUrgency).toBe('undetermined');
  });

  it('measures progress from the basis date and clamps at the deadline', () => {
    expect(viewFor('CC-104').clocks[0].progress).toBeCloseTo(20 / 30, 5);
    expect(viewFor('CC-101').clocks[0].progress).toBe(1);
    expect(viewFor('CC-107').clocks[0].progress).toBeCloseTo(10 / 30, 5);
  });

  it('flags a determination as stale when a fact was confirmed after it ran', () => {
    expect(viewFor('CC-108').determination?.stale).toBe(false);
    const base = records[7];
    const stale: ComplaintRecord = {
      ...base,
      determination: { ...base.determination, ranAt: '2026-01-01T00:00:00.000Z' },
    };
    expect(buildView(stale, asOf).determination?.stale).toBe(true);
  });

  it('counts the twelve demo complaints into the SPEC §9 tiles', () => {
    const views = records.map((record) => buildView(record, asOf));
    expect(summarize(views)).toEqual({
      total: 12,
      breached: 2,
      critical: 3,
      warning: 2,
      watch: 2,
      onTrack: 2,
      undetermined: 0,
      filed: 1,
    });
  });

  it('sorts by worst urgency, then by the clock that runs out soonest', () => {
    const ordered = sortViews(records.map((record) => buildView(record, asOf)));
    expect(ordered.slice(0, 4).map((view) => [view.issueKey, view.worstUrgency])).toEqual([
      ['CC-112', 'breached'],
      ['CC-101', 'breached'],
      ['CC-108', 'critical'],
      ['CC-102', 'critical'],
    ]);
    expect(ordered.at(-1)?.worstUrgency).toBe('filed');
  });

  it('carries the cluster size it was given', () => {
    expect(buildView(records[4], asOf, 3).clusterSize).toBe(3);
  });
});

describe('markdown export', () => {
  const markdown = recordMarkdown(viewFor('CC-108'));

  it('names the complaint, the awareness date and the clocks', () => {
    expect(markdown).toContain('# Complaint CC-108');
    expect(markdown).toContain('- Awareness date:');
    expect(markdown).toContain('| Rule | Jurisdiction | Basis | Due | Urgency | State |');
    expect(markdown).toContain('US_803_53_WORKDAY');
  });

  it('quotes the evidence for each confirmed fact', () => {
    expect(markdown).toContain('**outcome**: serious_injury');
    expect(markdown).toContain('lead fracture');
  });

  it('always ends with the safety wording', () => {
    expect(markdown).toContain('Decision support - requires human review and approval.');
    expect(markdown).toContain('Synthetic demo data. Not validated for GxP or 21 CFR Part 11.');
  });

  it('says so when no determination has run', () => {
    const base = records[0];
    const undetermined: ComplaintRecord = { ...base, determination: { ...base.determination, ranAt: '' } };
    expect(recordMarkdown(buildView(undetermined, asOf))).toContain('No determination has been run on this record.');
  });
});
