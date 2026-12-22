/**
 * Gap-to-file readiness and the critical-path advisory (REQ-008, REQ-009).
 * The advisory lists options. It never tells anyone what to do: that call belongs to
 * Regulatory Affairs.
 */

import type { ReadinessItem } from './types';

/** Why each readiness item gates filing. Keyed by item id; unknown ids get a generic line. */
const WHY: Record<string, string> = {
  'device-identified': 'A report has to identify the device, model and lot.',
  'patient-impact': 'Outcome drives which rule applies and which clock runs.',
  investigation: 'Findings usually arrive after the clock, not before it.',
  'risk-assessment': 'The health-hazard evaluation informs the reportability decision a person makes.',
  'ra-review': 'A person has to sign off before anything is filed.',
  'report-draft': 'The filing needs a draft before it can be submitted.',
};

const GENERIC_WHY = 'Required before the record can be filed.';

export interface FilingReadiness {
  items: readonly ReadinessItem[];
  /** Expected close of the manufacturer investigation, if anyone recorded one. */
  investigationEta?: string;
  lastEvaluatedAt?: string;
}

export interface ReadinessReport {
  complete: boolean;
  total: number;
  done: number;
  /** Every item, done or open, in checklist order. */
  items: ReadinessItem[];
  gaps: ReadinessItem[];
  /** Options to consider with Regulatory Affairs, never instructions. */
  options: string[];
}

const whyOf = (item: ReadinessItem): string => WHY[item.id] ?? GENERIC_WHY;

/** The checklist every new record starts with, all items open. */
export const baseReadiness = (): ReadinessItem[] => [
  { id: 'device-identified', label: 'Device, model and lot identified', required: true, done: false },
  { id: 'patient-impact', label: 'Patient impact recorded', required: true, done: false },
  { id: 'investigation', label: 'Investigation opened with the manufacturer', required: true, done: false },
  { id: 'risk-assessment', label: 'Risk assessment attached', required: true, done: false },
  { id: 'ra-review', label: 'Regulatory Affairs review complete', required: true, done: false },
  { id: 'report-draft', label: 'Draft report prepared', required: true, done: false },
];

export const gapDetail = (item: ReadinessItem): { id: string; label: string; why: string } => ({
  id: item.id,
  label: item.label,
  why: whyOf(item),
});

/**
 * `dueDate` is the earliest live deadline. When the investigation is expected to
 * close after it, the advisory offers the file-now-and-supplement route.
 */
export const evaluateReadiness = (
  readiness: FilingReadiness,
  dueDate?: string,
): ReadinessReport => {
  const total = readiness.items.length;
  const done = readiness.items.filter((item) => item.done).length;
  const gaps = readiness.items.filter((item) => !item.done);
  const complete = gaps.length === 0;

  if (complete) {
    return {
      complete,
      total,
      done,
      items: [...readiness.items],
      gaps,
      options: ['Every readiness item is complete. Nothing is gating the filing.'],
    };
  }

  const options = [
    `Open items: ${gaps.map((item) => item.label).join(', ')}. Consider filing the initial report with these items marked pending and supplementing when they close.`,
  ];

  const eta = readiness.investigationEta;
  const investigationOpen = gaps.some((item) => item.id === 'investigation');
  if (eta && dueDate && investigationOpen) {
    options.push(
      eta > dueDate
        ? `The investigation is expected to close on ${eta}, after the ${dueDate} deadline. Consider filing a partial initial report before ${dueDate} and supplementing with the findings.`
        : `The investigation is expected to close on ${eta}, before the ${dueDate} deadline. Waiting for it is one option; filing early is another.`,
    );
  }

  return { complete, total, done, items: [...readiness.items], gaps, options };
};
