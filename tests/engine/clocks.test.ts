import { describe, expect, it } from 'vitest';
import { dueDateFor, makeClock } from '../../src/engine/clocks';
import { conservativeRule, ruleById, ruleLabel, rulesFor } from '../../src/engine/packs';
import { usFdaRules } from '../../src/engine/packs/usFda';
import { euMdrRules } from '../../src/engine/packs/euMdr';

/** Golden cases G-01 to G-12 from docs/SPEC.md §11.1. */
describe('clocks', () => {
  it('G-01 US_803_50_CALENDAR from 2026-03-02 is due 2026-04-01', () => {
    expect(dueDateFor(ruleById('US_803_50_CALENDAR'), '2026-03-02')).toBe('2026-04-01');
  });

  it('G-02 a 30 day calendar clock landing on a Sunday does not roll forward', () => {
    expect(dueDateFor(ruleById('US_803_50_CALENDAR'), '2026-03-06')).toBe('2026-04-05');
  });

  it('G-03 US_803_53_WORKDAY skips Memorial Day', () => {
    expect(dueDateFor(ruleById('US_803_53_WORKDAY'), '2026-05-21')).toBe('2026-05-29');
  });

  it('G-04 five work days skip Juneteenth', () => {
    expect(dueDateFor(ruleById('US_803_53_WORKDAY'), '2026-06-17')).toBe('2026-06-25');
  });

  it('G-05 US_806_10_WORKDAY skips observed Independence Day', () => {
    expect(dueDateFor(ruleById('US_806_10_WORKDAY'), '2026-06-29')).toBe('2026-07-14');
  });

  it('G-06 EU_87_15DAY from 2026-03-02 is due 2026-03-17', () => {
    expect(dueDateFor(ruleById('EU_87_15DAY'), '2026-03-02')).toBe('2026-03-17');
  });

  it('G-07 EU_87_2DAY from 2026-03-02 is due 2026-03-04 with no weekend roll-forward', () => {
    expect(dueDateFor(ruleById('EU_87_2DAY'), '2026-03-02')).toBe('2026-03-04');
  });

  it('G-08 EU_87_10DAY from 2026-03-02 is due 2026-03-12', () => {
    expect(dueDateFor(ruleById('EU_87_10DAY'), '2026-03-02')).toBe('2026-03-12');
  });

  it('G-09 US_803_56_SUPPLEMENTAL counts from the new information date', () => {
    expect(dueDateFor(ruleById('US_803_56_SUPPLEMENTAL'), '2026-02-10')).toBe('2026-03-12');
  });

  it('G-10 a 30 day calendar clock crosses the year boundary', () => {
    expect(dueDateFor(ruleById('US_803_50_CALENDAR'), '2026-12-20')).toBe('2027-01-19');
  });

  it('G-11 a 30 day calendar clock handles a leap year', () => {
    expect(dueDateFor(ruleById('US_803_50_CALENDAR'), '2028-02-01')).toBe('2028-03-02');
  });

  it('G-12 five work days skip New Year observed on 2027-12-31', () => {
    expect(dueDateFor(ruleById('US_803_53_WORKDAY'), '2027-12-28')).toBe('2028-01-05');
  });

  it('builds a clock carrying its rule, basis date and citation', () => {
    const clock = makeClock(ruleById('EU_87_15DAY'), '2026-03-02', 'provisional');
    expect(clock).toMatchObject({
      id: 'EU:EU_87_15DAY',
      jurisdiction: 'EU',
      ruleId: 'EU_87_15DAY',
      basisDate: '2026-03-02',
      dueDate: '2026-03-17',
      totalDays: 15,
      state: 'provisional',
      citation: 'Art. 87(3)',
    });
  });
});

describe('rule packs', () => {
  it('cites the paragraph of EU MDR Article 87 that sets each deadline', () => {
    // Regulation (EU) 2017/745, Article 87: (3) 15 days, (4) 2 days, (5) 10 days.
    expect(Object.fromEntries(rulesFor('EU').map((rule) => [rule.days, rule.citation]))).toEqual({
      2: 'Art. 87(4)',
      10: 'Art. 87(5)',
      15: 'Art. 87(3)',
    });
  });

  it('names a rule by its label and falls back to the id', () => {
    expect(ruleLabel('US_803_50_CALENDAR')).toBe('30-day report, death, serious injury or device malfunction');
    expect(ruleLabel('RETIRED_RULE')).toBe('RETIRED_RULE');
  });

  it('keeps the frozen rule ids from docs/SPEC.md §4.6', () => {
    expect(usFdaRules.map((rule) => rule.id)).toEqual([
      'US_803_53_WORKDAY',
      'US_803_50_CALENDAR',
      'US_803_56_SUPPLEMENTAL',
      'US_806_10_WORKDAY',
    ]);
    expect(euMdrRules.map((rule) => rule.id)).toEqual([
      'EU_87_2DAY',
      'EU_87_10DAY',
      'EU_87_15DAY',
    ]);
  });

  it('uses the most conservative rule per jurisdiction for provisional clocks', () => {
    expect(conservativeRule('US').id).toBe('US_803_53_WORKDAY');
    expect(conservativeRule('EU').id).toBe('EU_87_2DAY');
  });
});
