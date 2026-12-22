/**
 * The wording helpers the panel and board share (docs/SPEC.md §8).
 */

import { describe, expect, it } from 'vitest';
import { clockStateText, factLabel, progressText, remainingText, valueText, isAccountId } from '../../src/ui/format';

describe('remainingText', () => {
  it('reads overdue days, not negative numbers', () => {
    expect(remainingText(-11)).toBe('11 days overdue');
    expect(remainingText(-1)).toBe('1 day overdue');
  });

  it('reads the deadline day as due today', () => {
    expect(remainingText(0)).toBe('Due today');
  });

  it('reads remaining days with correct plurality', () => {
    expect(remainingText(1)).toBe('1 day left');
    expect(remainingText(2)).toBe('2 days left');
  });
});

describe('progressText', () => {
  it('reports elapsed days out of the window', () => {
    expect(progressText({ basisDate: '2026-06-01', dueDate: '2026-07-01', progress: 0.5, totalDays: 30 })).toBe(
      '15 of 30 days elapsed',
    );
  });

  it('rounds a partly elapsed day', () => {
    expect(progressText({ basisDate: '2026-06-01', dueDate: '2026-06-06', progress: 0.4, totalDays: 5 })).toBe(
      '2 of 5 days elapsed',
    );
  });
});

describe('labels', () => {
  it('names facts for people', () => {
    expect(factLabel('device_malfunction')).toBe('Device malfunction');
    expect(factLabel('unknown_fact')).toBe('unknown_fact');
  });

  it('reads booleans as yes and no', () => {
    expect(valueText(true)).toBe('Yes');
    expect(valueText(false)).toBe('No');
    expect(valueText('serious_injury')).toBe('Serious injury');
    expect(valueText('no_harm')).toBe('No harm');
    expect(valueText('LOT-2026-0601')).toBe('LOT-2026-0601');
  });

  it('says provisional or confirmed, never a bare state', () => {
    expect(clockStateText('provisional')).toBe('Provisional');
    expect(clockStateText('confirmed')).toBe('Confirmed');
  });
});

describe('isAccountId', () => {
  it('recognises both Atlassian account id shapes', () => {
    expect(isAccountId('712020:00000000-0000-4000-8000-000000000000')).toBe(true);
    expect(isAccountId('5be24ad8b1653240376955d2')).toBe(true);
  });

  it('leaves labels the app wrote as text', () => {
    for (const label of ['system', 'unknown', 'demo', 'preview', '']) expect(isAccountId(label), label).toBe(false);
  });
});
