import { describe, expect, it } from 'vitest';
import { appendAuditEvent } from '../../src/engine/audit';
import { verifyAuditChain } from '../../src/engine/audit';
import { evaluateReadiness } from '../../src/engine/readiness';
import type { ReadinessItem } from '../../src/engine/types';

const item = (id: string, done: boolean): ReadinessItem => ({
  id,
  label: `Item ${id}`,
  required: true,
  done,
});

describe('audit chain', () => {
  it('H-01 verifies three events, then fails from the mutated event', () => {
    let events = appendAuditEvent([], { at: '2026-03-01T09:00:00.000Z', actor: 'analyst', action: 'record.created', detail: { issueKey: 'CC-108' } });
    events = appendAuditEvent(events, { at: '2026-03-01T09:05:00.000Z', actor: 'analyst', action: 'awareness.set', detail: { date: '2026-02-20' } });
    events = appendAuditEvent(events, { at: '2026-03-01T09:10:00.000Z', actor: 'analyst', action: 'fact.confirmed', detail: { fact: 'outcome', value: 'serious_injury' } });

    expect(events.map((event) => event.seq)).toEqual([1, 2, 3]);
    expect(verifyAuditChain(events)).toEqual({ valid: true, checked: 3 });

    const tampered = events.map((event) =>
      event.seq === 2 ? { ...event, detail: { date: '2026-03-20' } } : event,
    );
    const result = verifyAuditChain(tampered);
    expect(result.valid).toBe(false);
    expect(result.brokenAt).toBe(2);
  });

  it('detects a removed event', () => {
    let events = appendAuditEvent([], { at: '2026-03-01T09:00:00.000Z', actor: 'analyst', action: 'a' });
    events = appendAuditEvent(events, { at: '2026-03-01T09:01:00.000Z', actor: 'analyst', action: 'b' });
    events = appendAuditEvent(events, { at: '2026-03-01T09:02:00.000Z', actor: 'analyst', action: 'c' });
    const result = verifyAuditChain([events[0], events[2]]);
    expect(result.valid).toBe(false);
    expect(result.brokenAt).toBe(2);
  });

  it('does not care about object key order in a detail payload', () => {
    const a = appendAuditEvent([], { at: '2026-03-01T09:00:00.000Z', actor: 'analyst', action: 'x', detail: { b: 1, a: 2 } });
    const reordered = a.map((event) => ({ ...event, detail: { a: 2, b: 1 } }));
    expect(verifyAuditChain(reordered).valid).toBe(true);
  });

  it('chains every event to the one before it', () => {
    const events = appendAuditEvent(
      appendAuditEvent([], { at: '2026-03-01T09:00:00.000Z', actor: 'analyst', action: 'a' }),
      { at: '2026-03-01T09:01:00.000Z', actor: 'analyst', action: 'b' },
    );
    expect(events[0].prevHash).toBe('0'.repeat(64));
    expect(events[1].prevHash).toBe(events[0].hash);
    expect(events[0].hash).not.toBe(events[1].hash);
  });
});

describe('readiness', () => {
  it('reports a complete checklist with nothing gating', () => {
    const report = evaluateReadiness({ items: [item('device-identified', true), item('ra-review', true)] });
    expect(report.complete).toBe(true);
    expect(report.gaps).toEqual([]);
    expect(report.options).toHaveLength(1);
  });

  it('REQ-008 lists the open items with why each one gates filing', () => {
    const report = evaluateReadiness({
      items: [item('device-identified', true), item('investigation', false), item('risk-assessment', false)],
    });
    expect(report.complete).toBe(false);
    expect(report.total).toBe(3);
    expect(report.done).toBe(1);
    expect(report.gaps.map((gap) => gap.id)).toEqual(['investigation', 'risk-assessment']);
    expect(report.options[0]).toContain('Item investigation');
    expect(report.options[0]).toContain('Consider');
  });

  it('REQ-009 offers the file-early route when the investigation closes after the deadline', () => {
    const report = evaluateReadiness(
      { items: [item('investigation', false)], investigationEta: '2026-04-10' },
      '2026-03-20',
    );
    expect(report.options[1]).toContain('2026-04-10');
    expect(report.options[1]).toContain('after the 2026-03-20 deadline');
    expect(report.options[1]).toContain('Consider filing a partial initial report');
  });

  it('REQ-009 offers both options when the investigation closes before the deadline', () => {
    const report = evaluateReadiness(
      { items: [item('investigation', false)], investigationEta: '2026-03-18' },
      '2026-03-20',
    );
    expect(report.options[1]).toContain('one option');
  });

  it('never instructs: every advisory line is phrased as an option', () => {
    const report = evaluateReadiness(
      { items: [item('investigation', false), item('report-draft', false)], investigationEta: '2026-04-10' },
      '2026-03-20',
    );
    expect(report.options.every((option) => !/^you must|^file |^submit /i.test(option))).toBe(true);
  });
});
