/**
 * Fact names and values in words, shared by the rule trace and the UI so a reader
 * never sees a code name.
 */

const FACT_LABEL: Record<string, string> = {
  outcome: 'Outcome',
  serious_public_health_threat: 'Serious public health threat',
  remedial_action_required: 'Remedial action required',
  correction_or_removal_planned: 'Correction or removal planned',
  unanticipated_serious_deterioration: 'Unanticipated serious deterioration',
  device_malfunction: 'Device malfunction',
  failure_mode: 'Failure mode',
  product: 'Product',
  model: 'Model',
  lot: 'Lot',
  implanted: 'Implanted',
};

export const factLabel = (fact: string): string => FACT_LABEL[fact] ?? fact;

/** Outcome codes in words. Free-text values such as a lot number are not in the map and stay as typed. */
const OUTCOME_TEXT: Record<string, string> = {
  death: 'Death',
  serious_injury: 'Serious injury',
  malfunction: 'Malfunction',
  no_harm: 'No harm',
};

export const valueText = (value: unknown): string => {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  const text = String(value);
  return OUTCOME_TEXT[text] ?? text;
};
