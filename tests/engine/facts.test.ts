import { describe, expect, it } from 'vitest';
import { quoteFound, missingRequiredFacts, suggestFacts, validateSuggestions, type FactSource } from '../../src/engine/facts';
import type { ConfirmedFact } from '../../src/engine/types';

/** Text shaped like a real complaint, written for this fixture. */
const description: FactSource = {
  ref: 'description',
  text: [
    'Product: InfuLine infusion pump',
    'Model: IL-40',
    'Lot LOT-2026-0601',
    'A clinician reported that the occlusion alarm failed during a transfusion and the patient was hospitalised with a serious injury.',
  ].join('\n'),
};

const comment: FactSource = {
  ref: 'comment-9001',
  text: 'The battery will not hold charge after 14 months. No patient harm reported. A recall is being discussed.',
};

const confirmed = (fact: ConfirmedFact['fact']): ConfirmedFact => ({
  fact,
  value: true,
  quote: 'x',
  sourceRef: 'description',
  confirmedBy: 'person',
  confirmedAt: '2026-01-01T00:00:00.000Z',
});

describe('fact suggestions', () => {
  it('proposes device, model, lot and failure mode with the containing sentence', () => {
    const suggestions = suggestFacts([description, comment]);
    const byFact = new Map(suggestions.map((suggestion) => [suggestion.fact, suggestion]));

    expect(byFact.get('model')?.value).toBe('IL-40');
    expect(byFact.get('lot')?.value).toBe('LOT-2026-0601');
    expect(byFact.get('product')?.value).toBe('InfuLine infusion pump');
    expect(byFact.get('failure_mode')?.value).toBe('occlusion alarm fails');
    expect(byFact.get('failure_mode')?.sourceRef).toBe('description');
  });

  it('prefers a death over a malfunction in the same text', () => {
    const suggestions = suggestFacts([{ ref: 'description', text: 'The pump failed and the patient died.' }]);
    expect(suggestions.find((suggestion) => suggestion.fact === 'outcome')?.value).toBe('death');
  });

  it('reads the strongest outcome once per fact key', () => {
    const suggestions = suggestFacts([description, comment]);
    const outcomes = suggestions.filter((suggestion) => suggestion.fact === 'outcome');
    expect(outcomes).toHaveLength(1);
    expect(outcomes[0].value).toBe('serious_injury');
  });

  it('quotes exactly the sentence it took the value from', () => {
    const suggestion = suggestFacts([comment]).find((entry) => entry.fact === 'failure_mode');
    expect(suggestion?.quote).toBe('The battery will not hold charge after 14 months.');
  });

  it('marks device malfunction and remedial action from wording in the text', () => {
    const suggestions = suggestFacts([comment]);
    const byFact = new Map(suggestions.map((suggestion) => [suggestion.fact, suggestion]));
    expect(byFact.get('device_malfunction')?.value).toBe(true);
    expect(byFact.get('remedial_action_required')?.value).toBe(true);
    expect(byFact.get('correction_or_removal_planned')?.value).toBe(true);
  });

  it('suggests nothing for a failure mode outside the vocabulary', () => {
    const suggestions = suggestFacts([{ ref: 'description', text: 'The display flickered once.' }]);
    expect(suggestions.some((suggestion) => suggestion.fact === 'failure_mode')).toBe(false);
  });
});

describe('quote validation', () => {
  it('keeps a suggestion whose quote appears in the named source', () => {
    const suggestions = suggestFacts([description]);
    expect(validateSuggestions(suggestions, [description])).toHaveLength(suggestions.length);
  });

  it('drops a suggestion whose quote is not in the source', () => {
    const tampered = suggestFacts([description]).map((suggestion) => ({ ...suggestion, quote: 'the device exploded' }));
    expect(validateSuggestions(tampered, [description])).toHaveLength(0);
  });

  it('drops a suggestion that names a source that does not exist', () => {
    const suggestions = suggestFacts([description]).map((suggestion) => ({ ...suggestion, sourceRef: 'comment-1' }));
    expect(validateSuggestions(suggestions, [description])).toHaveLength(0);
  });

  it('ignores whitespace and line breaks when comparing quotes', () => {
    expect(quoteFound('Model:  IL-40\nLot', 'Model: IL-40 Lot LOT-2026-0601')).toBe(true);
    expect(quoteFound('', description.text)).toBe(false);
  });
});

describe('required facts', () => {
  it('names the facts still missing before a determination can run', () => {
    expect(missingRequiredFacts([confirmed('outcome')])).toEqual(['device_malfunction']);
    expect(missingRequiredFacts([confirmed('outcome'), confirmed('device_malfunction')])).toEqual([]);
  });
});
