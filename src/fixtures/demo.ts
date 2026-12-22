/**
 * Synthetic demo dataset from docs/SPEC.md §9. Twelve complaints, all already
 * determined, every date relative to the injected `asOf` so time travel works.
 * No Forge imports: this runs in tests and in the UI shell.
 */

import { evaluateDecision } from '../engine/decision';
import { addCalendarDays } from '../engine/dates';
import { baseReadiness } from '../engine/readiness';
import type {
  AwarenessCandidate,
  Clock,
  ComplaintRecord,
  ConfirmedFact,
  FactValue,
  Jurisdiction,
  Outcome,
} from '../engine/types';

const DEMO_USER = 'demo';

/** Names used in the demo story, invented for the submission. */
interface DemoSpec {
  seq: number;
  product: string;
  model: string;
  lot: string;
  failureMode: string;
  country: string;
  jurisdiction: Jurisdiction;
  ruleId: string;
  /** Days before asOf when the team says it became aware. */
  awarenessOffset: number;
  /** D-08 only: the claimed date, later than the real evidence date. */
  claimedOffset?: number;
  outcome: Outcome;
  malfunction: boolean;
  remedialAction?: boolean;
  filed?: boolean;
  /** D-12 only: the record cannot be filed yet. */
  blocked?: boolean;
}

const SPECS: DemoSpec[] = [
  { seq: 1, product: 'InfuLine', model: 'IL-40', lot: 'LOT-2026-0601', failureMode: 'occlusion alarm fails', country: 'United States', jurisdiction: 'US', ruleId: 'US_803_50_CALENDAR', awarenessOffset: 40, outcome: 'serious_injury', malfunction: true },
  { seq: 2, product: 'InfuLine', model: 'IL-40', lot: 'LOT-2026-0702', failureMode: 'occlusion alarm fails', country: 'United States', jurisdiction: 'US', ruleId: 'US_803_50_CALENDAR', awarenessOffset: 28, outcome: 'serious_injury', malfunction: true },
  { seq: 3, product: 'GlucoRead', model: 'GR-9', lot: 'LOT-2026-0311', failureMode: 'reading drift', country: 'United States', jurisdiction: 'US', ruleId: 'US_803_50_CALENDAR', awarenessOffset: 60, outcome: 'serious_injury', malfunction: false, filed: true },
  { seq: 4, product: 'VitalSense', model: 'VS-2', lot: 'LOT-2026-0520', failureMode: 'battery will not hold charge', country: 'United States', jurisdiction: 'US', ruleId: 'US_803_50_CALENDAR', awarenessOffset: 20, outcome: 'serious_injury', malfunction: true },
  { seq: 5, product: 'CardioLine', model: 'CX-2', lot: 'LOT-2026-0815', failureMode: 'battery will not hold charge', country: 'United States', jurisdiction: 'US', ruleId: 'US_803_50_CALENDAR', awarenessOffset: 22, outcome: 'serious_injury', malfunction: true },
  { seq: 6, product: 'SteriPack', model: 'SP-7', lot: 'LOT-2026-0410', failureMode: 'seal integrity failure', country: 'Ireland', jurisdiction: 'EU', ruleId: 'EU_87_15DAY', awarenessOffset: 11, outcome: 'serious_injury', malfunction: true },
  { seq: 7, product: 'OrthoFix', model: 'OF-3', lot: 'LOT-2026-0215', failureMode: 'screw back-out', country: 'United States', jurisdiction: 'US', ruleId: 'US_803_50_CALENDAR', awarenessOffset: 10, outcome: 'serious_injury', malfunction: true },
  { seq: 8, product: 'NeuroStim', model: 'NS-5', lot: 'LOT-2026-0912', failureMode: 'lead fracture', country: 'United States', jurisdiction: 'US', ruleId: 'US_803_53_WORKDAY', awarenessOffset: 18, claimedOffset: 6, outcome: 'serious_injury', malfunction: true, remedialAction: true },
  { seq: 9, product: 'CardioLine', model: 'CX-2', lot: 'LOT-2026-0815', failureMode: 'battery will not hold charge', country: 'United States', jurisdiction: 'US', ruleId: 'US_803_50_CALENDAR', awarenessOffset: 26, outcome: 'serious_injury', malfunction: true },
  { seq: 10, product: 'InfuLine', model: 'IL-40', lot: 'LOT-2026-0930', failureMode: 'occlusion alarm fails', country: 'Germany', jurisdiction: 'EU', ruleId: 'EU_87_15DAY', awarenessOffset: 3, outcome: 'serious_injury', malfunction: true },
  { seq: 11, product: 'CardioLine', model: 'CX-2', lot: 'LOT-2026-0815', failureMode: 'battery will not hold charge', country: 'United States', jurisdiction: 'US', ruleId: 'US_803_50_CALENDAR', awarenessOffset: 28, outcome: 'serious_injury', malfunction: true },
  { seq: 12, product: 'GlucoRead', model: 'GR-9', lot: 'LOT-2026-0311', failureMode: 'reading drift', country: 'United States', jurisdiction: 'US', ruleId: 'US_803_50_CALENDAR', awarenessOffset: 50, outcome: 'serious_injury', malfunction: false, blocked: true },
];

const D12_GAPS = new Set(['investigation', 'risk-assessment', 'report-draft']);

const fact = (
  name: ConfirmedFact['fact'],
  value: FactValue,
  quote: string,
  confirmedAt: string,
): ConfirmedFact => ({
  fact: name,
  value,
  quote,
  sourceRef: 'description',
  confirmedBy: DEMO_USER,
  confirmedAt,
});

const awarenessStory = (spec: DemoSpec, asOf: string): AwarenessCandidate[] => {
  if (spec.seq !== 8) return [];
  const realDate = addCalendarDays(asOf, -18);
  return [
    {
      date: realDate,
      quote: `Field service call log: the customer described a lead fracture on ${realDate}.`,
      sourceRef: 'comment-10412',
      ambiguous: false,
      recommended: true,
    },
  ];
};

const build = (spec: DemoSpec, asOf: string): ComplaintRecord => {
  const issueKey = `CC-${100 + spec.seq}`;
  // D-08 is the one row whose real awareness date is earlier than the claimed one.
  const claimed = addCalendarDays(asOf, -(spec.claimedOffset ?? spec.awarenessOffset));
  const createdAt = `${claimed}T09:00:00.000Z`;

  const facts: ConfirmedFact[] = [
    fact('outcome', spec.outcome, `Customer reported ${spec.failureMode}.`, createdAt),
    fact('failure_mode', spec.failureMode, `Customer reported ${spec.failureMode}.`, createdAt),
    fact('device_malfunction', spec.malfunction, `The unit showed ${spec.failureMode}.`, createdAt),
  ];
  if (spec.remedialAction) {
    facts.push(
      fact('remedial_action_required', true, 'Service bulletin and field replacement advised.', createdAt),
    );
  }

  const decision = evaluateDecision({
    jurisdictions: [spec.jurisdiction],
    facts,
    awarenessDate: claimed,
  });
  const clocks: Clock[] = decision.clocks.map((clock) =>
    spec.filed
      ? {
          ...clock,
          filedAt: addCalendarDays(clock.basisDate, clock.totalDays - 3),
          filingReference: `MDR-${issueKey}`,
        }
      : clock,
  );

  return {
    issueKey,
    createdAt,
    createdBy: DEMO_USER,
    demo: true,
    intake: {
      product: spec.product,
      model: spec.model,
      lot: spec.lot,
      reportedBy: 'Field service',
      countryOfIncident: spec.country,
      jurisdictions: [spec.jurisdiction],
      summary: `${spec.product} ${spec.model} ${spec.failureMode}`,
      patientImpact: 'No permanent harm reported at intake.',
    },
    awareness: {
      claimedDate: claimed,
      effectiveDate: claimed,
      reason: 'Date recorded by the intake coordinator.',
      sourceRef: 'intake',
      setBy: DEMO_USER,
      setAt: createdAt,
    },
    evidence: awarenessStory(spec, asOf),
    facts,
    suggestions: [],
    determination: {
      ranAt: createdAt,
      ranBy: DEMO_USER,
      outcome: decision.outcome,
      reportable: decision.reportable,
      clocks,
      trace: decision.trace,
    },
    clocks,
    readiness: {
      items: baseReadiness().map((item) => ({
        ...item,
        done: !(spec.blocked && D12_GAPS.has(item.id)),
        evidenceRef: spec.blocked && D12_GAPS.has(item.id) ? undefined : 'intake',
      })),
      lastEvaluatedAt: createdAt,
    },
    filings: spec.filed
      ? clocks.map((clock) => ({
          clockId: clock.id,
          filedAt: clock.filedAt as string,
          reference: clock.filingReference as string,
          by: DEMO_USER,
        }))
      : [],
    newInformation: [],
    escalation: { perClock: [] },
  };
};

/** The twelve demo complaints, dated relative to `asOf`. */
export const demoRecords = (asOf: string): ComplaintRecord[] =>
  SPECS.map((spec) => build(spec, asOf));

/** Demo issue keys, in dataset order. */
export const demoIssueKeys = (): string[] => SPECS.map((spec) => `CC-${100 + spec.seq}`);
