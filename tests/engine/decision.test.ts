import { describe, expect, it } from 'vitest';
import { evaluateDecision } from '../../src/engine/decision';
import type { ConfirmedFact, FactKey, FactValue, Jurisdiction } from '../../src/engine/types';

const awarenessDate = '2026-03-02';

const fact = (name: FactKey, value: FactValue): ConfirmedFact => ({
  fact: name,
  value,
  quote: `${name} noted in the complaint`,
  sourceRef: 'description',
  confirmedBy: 'analyst',
  confirmedAt: '2026-03-02T10:00:00.000Z',
});

const run = (
  facts: ConfirmedFact[],
  jurisdictions: Jurisdiction[] = ['US', 'EU'],
  extra: { newInformationDate?: string; unconfirmed?: FactKey[] } = {},
) => evaluateDecision({ jurisdictions, facts, awarenessDate, ...extra });

describe('determination', () => {
  it('T-01 gives one clock per jurisdiction and no 5-day clock without remedial action', () => {
    const decision = run([
      fact('outcome', 'serious_injury'),
      fact('remedial_action_required', false),
      fact('device_malfunction', false),
    ]);
    expect(decision.reportable).toBe(true);
    expect(decision.clocks.map((clock) => clock.ruleId)).toEqual([
      'EU_87_15DAY',
      'US_803_50_CALENDAR',
    ]);
    expect(decision.clocks.every((clock) => clock.state === 'confirmed')).toBe(true);
    expect(decision.clocks.map((clock) => clock.dueDate)).toEqual(['2026-03-17', '2026-04-01']);

    const workdayTrace = decision.trace.find((entry) => entry.ruleId === 'US_803_53_WORKDAY');
    expect(workdayTrace?.applies).toBe(false);
    expect(workdayTrace?.reason).toBe(
      'Remedial action required: No. The provisional deadline from this rule was superseded because the confirmed facts support a longer window.',
    );
  });

  it('T-02 lets the 2-day threat rule outrank the 10 and 15 day rules', () => {
    const decision = run([
      fact('outcome', 'serious_injury'),
      fact('device_malfunction', true),
      fact('serious_public_health_threat', true),
    ], ['EU']);
    expect(decision.clocks.map((clock) => clock.ruleId)).toEqual(['EU_87_2DAY']);
    expect(decision.clocks[0].dueDate).toBe('2026-03-04');

    const fifteen = decision.trace.find((entry) => entry.ruleId === 'EU_87_15DAY');
    expect(fifteen?.applies).toBe(true);
    expect(fifteen?.reason).toBe(
      'Outcome: Serious injury. Superseded by an earlier deadline for the same report.',
    );
  });

  it('T-03 reports not reportable when no rule applies and lists every rule', () => {
    const decision = run([fact('outcome', 'no_harm'), fact('device_malfunction', false)]);
    expect(decision.outcome).toBe('not_reportable');
    expect(decision.reportable).toBe(false);
    expect(decision.clocks).toEqual([]);
    expect(decision.trace).toHaveLength(7);
    expect(decision.trace.every((entry) => entry.applies === false)).toBe(true);
    expect(decision.trace.every((entry) => entry.reason.length > 0)).toBe(true);
  });

  it('T-04 treats an unconfirmed fact as absent and names it in the trace', () => {
    const decision = run([fact('outcome', 'serious_injury')], ['US'], {
      unconfirmed: ['device_malfunction'],
    });
    expect(decision.trace.find((entry) => entry.ruleId === 'US_803_50_CALENDAR')?.reason).toContain(
      'Outcome: Serious injury.',
    );
    const workday = run([fact('outcome', 'serious_injury')], ['US'], {
      unconfirmed: ['remedial_action_required'],
    });
    const entry = workday.trace.find((item) => item.ruleId === 'US_803_53_WORKDAY');
    expect(entry?.applies).toBe(false);
    expect(entry?.reason).toContain(
      'Remedial action required: not confirmed yet, so it does not count.',
    );
  });

  it('runs only the packs for the jurisdictions the record covers', () => {
    const usOnly = run([fact('outcome', 'serious_injury')], ['US']);
    expect(usOnly.clocks.map((clock) => clock.jurisdiction)).toEqual(['US']);
    expect(usOnly.trace.every((entry) => entry.jurisdiction === 'US')).toBe(true);
  });

  it('G-09 adds a supplemental clock from the new-information date', () => {
    const decision = run(
      [fact('outcome', 'serious_injury'), fact('device_malfunction', false)],
      ['US'],
      { newInformationDate: '2026-02-10' },
    );
    const supplemental = decision.clocks.find((clock) => clock.ruleId === 'US_803_56_SUPPLEMENTAL');
    expect(supplemental?.basisDate).toBe('2026-02-10');
    expect(supplemental?.dueDate).toBe('2026-03-12');
    expect(supplemental?.state).toBe('confirmed');
  });

  it('leaves out the supplemental clock when no new information date is recorded', () => {
    const decision = run([fact('outcome', 'serious_injury')], ['US']);
    expect(decision.clocks.map((clock) => clock.ruleId)).toEqual(['US_803_50_CALENDAR']);
    const entry = decision.trace.find((item) => item.ruleId === 'US_803_56_SUPPLEMENTAL');
    expect(entry?.applies).toBe(false);
    expect(entry?.reason).toBe('No date for new information is recorded.');
  });

  it('adds the 10 work-day correction or removal clock when both facts hold', () => {
    const decision = run(
      [
        fact('outcome', 'serious_injury'),
        fact('device_malfunction', true),
        fact('remedial_action_required', true),
        fact('correction_or_removal_planned', true),
      ],
      ['US'],
    );
    const ids = decision.clocks.map((clock) => clock.ruleId);
    expect(ids).toContain('US_806_10_WORKDAY');
    expect(ids).toContain('US_803_53_WORKDAY');
    expect(decision.clocks.find((clock) => clock.ruleId === 'US_806_10_WORKDAY')?.dueDate).toBe(
      '2026-03-16',
    );
  });

  it('keeps a per-category winner so a report clock is not outranked by a correction clock', () => {
    const decision = run(
      [fact('outcome', 'serious_injury'), fact('device_malfunction', true)],
      ['US'],
    );
    expect(decision.clocks).toHaveLength(1);
    expect(decision.clocks[0].ruleId).toBe('US_803_50_CALENDAR');
  });

  it('says in the trace when the conservative intake deadline was superseded', () => {
    const decision = run(
      [fact('outcome', 'serious_injury'), fact('device_malfunction', true)],
      ['US'],
    );
    const conservative = decision.trace.find((entry) => entry.ruleId === 'US_803_53_WORKDAY');
    expect(conservative?.applies).toBe(false);
    expect(conservative?.reason).toBe(
      'Remedial action required: not recorded. The provisional deadline from this rule was superseded because the confirmed facts support a longer window.',
    );
  });

  it('writes every trace reason in plain sentences, with no code names or doubled full stops', () => {
    const cases = [
      run([]),
      run([fact('outcome', 'no_harm'), fact('device_malfunction', false)]),
      run([fact('outcome', 'serious_injury'), fact('serious_public_health_threat', true)]),
      run([fact('outcome', 'death'), fact('remedial_action_required', true)]),
      run([], ['US', 'EU'], {
        unconfirmed: ['outcome', 'device_malfunction', 'remedial_action_required', 'correction_or_removal_planned'],
      }),
    ];
    for (const { reason } of cases.flatMap((decision) => decision.trace)) {
      expect(reason).toMatch(/^[A-Z].*\.$/);
      expect(reason).not.toMatch(/_|=|\.\.|;/);
    }
  });

  it('names unconfirmed facts the reason did not already mention', () => {
    const decision = run([], ['US'], {
      unconfirmed: ['remedial_action_required', 'correction_or_removal_planned'],
    });
    expect(decision.trace.find((entry) => entry.ruleId === 'US_806_10_WORKDAY')?.reason).toBe(
      'Remedial action required: not confirmed yet, so it does not count. Also not confirmed: Correction or removal planned.',
    );
  });
});
