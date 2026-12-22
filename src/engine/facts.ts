/**
 * Rule-based fact extractor (REQ-005). Reads the issue text and proposes facts with a
 * verbatim quote and a source reference. It proposes; a human confirms. The decision
 * engine only ever sees confirmed facts.
 *
 * The vocabulary is fixed and documented in docs/SPEC.md §4.4. The optional LLM
 * extractor (M8) can go beyond it, and every value still has to pass `quoteFound`.
 */

import { collapseWhitespace, sentenceAround } from './text';
import type { FactKey, FactSuggestion, FactValue, Outcome } from './types';

export interface FactSource {
  /** `description` or a comment id. */
  ref: string;
  text: string;
}

interface ValuePattern {
  fact: FactKey;
  value: FactValue;
  match: RegExp;
  confidence: number;
}

interface TextPattern {
  fact: FactKey;
  match: RegExp;
  confidence: number;
  transform: (raw: string) => string;
}

/** Facts the determination cannot run without. */
export const REQUIRED_FACTS: readonly FactKey[] = ['outcome', 'device_malfunction'];

/**
 * Ordered by strength: a death outranks a malfunction in the same complaint, and one
 * outcome suggestion per fact key wins.
 */
const OUTCOME_PATTERNS: ValuePattern[] = [
  { fact: 'outcome', value: 'death', match: /\b(death|died|fatal(?:ity)?|deceased)\b/i, confidence: 0.9 },
  {
    fact: 'outcome',
    value: 'serious_injury',
    match: /\b(serious injury|seriously injur(?:ed|y)|hospitali[sz](?:ed|ation)|life[- ]threatening|permanent (?:harm|impairment))\b/i,
    confidence: 0.85,
  },
  { fact: 'outcome', value: 'no_harm', match: /\b(no (?:patient )?(?:injury|harm)|without (?:injury|harm))\b/i, confidence: 0.8 },
  {
    fact: 'outcome',
    value: 'malfunction',
    match: /\b(malfunction(?:ed|s)?|device failure|failed)\b/i,
    confidence: 0.55,
  },
];

const BOOLEAN_PATTERNS: ValuePattern[] = [
  {
    fact: 'device_malfunction',
    value: true,
    match: /\b(malfunction(?:ed|s)?|device failure|failure|failed|defect(?:ive)?|fault(?:y)?)\b/i,
    confidence: 0.6,
  },
  {
    fact: 'remedial_action_required',
    value: true,
    match: /\b(recall(?:ed)?|field safety corrective action|FSCA|removal|correction)\b/i,
    confidence: 0.7,
  },
  {
    fact: 'correction_or_removal_planned',
    value: true,
    match: /\b(recall(?:ed)?|correction|removal)\b/i,
    confidence: 0.6,
  },
  {
    fact: 'serious_public_health_threat',
    value: true,
    match: /\b(public health threat|widespread (?:harm|risk)|outbreak)\b/i,
    confidence: 0.75,
  },
  {
    fact: 'unanticipated_serious_deterioration',
    value: true,
    match: /\b(unanticipated|unexpected) (?:serious )?deterioration\b/i,
    confidence: 0.8,
  },
  { fact: 'implanted', value: true, match: /\bimplant(?:ed|ation)?\b/i, confidence: 0.7 },
];

const normalizeLot = (raw: string): string => {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9-]/g, '');
  return cleaned.startsWith('LOT-') ? cleaned : `LOT-${cleaned}`;
};

const TEXT_PATTERNS: TextPattern[] = [
  { fact: 'lot', match: /\b(LOT-[A-Z0-9][A-Z0-9-]{2,})\b/, confidence: 0.85, transform: normalizeLot },
  {
    fact: 'lot',
    match: /\blot(?:\s+(?:number|no\.?|#))?\s*[:\-]?\s*([A-Za-z0-9][A-Za-z0-9-]{2,})\b/i,
    confidence: 0.8,
    transform: normalizeLot,
  },
  {
    fact: 'model',
    match: /\bmodel(?:\s+(?:number|no\.?|#))?\s*[:\-]?\s*([A-Za-z0-9][A-Za-z0-9-]{1,})\b/i,
    confidence: 0.8,
    transform: (raw) => raw.toUpperCase(),
  },
  {
    fact: 'product',
    match: /\bproduct(?:\s+name)?\s*[:\-]\s*([^.,;\n]{2,40})/i,
    confidence: 0.7,
    transform: (raw) => collapseWhitespace(raw),
  },
];

/**
 * The failure-mode vocabulary. A complaint that matches none of these keeps
 * `failure_mode` unconfirmed rather than guessing.
 */
const FAILURE_MODES: { match: RegExp; value: string }[] = [
  { match: /\bbattery (?:will not|won't|does not|doesn't) (?:hold|keep) (?:a )?charge\b/i, value: 'battery will not hold charge' },
  { match: /\bocclusion alarm\b/i, value: 'occlusion alarm fails' },
  { match: /\bseal integrity\b/i, value: 'seal integrity failure' },
  { match: /\blead fracture\b/i, value: 'lead fracture' },
  { match: /\bscrew back-?out\b/i, value: 'screw back-out' },
  { match: /\breading drift|\bdrifts? (?:high|low)\b/i, value: 'reading drift' },
];

const quoteFor = (source: FactSource, match: RegExpMatchArray): string =>
  sentenceAround(source.text, match.index ?? 0, (match.index ?? 0) + match[0].length);

/** True when `quote` appears in `text` once formatting whitespace is ignored. */
export const quoteFound = (quote: string, text: string): boolean =>
  collapseWhitespace(quote).length > 0 && collapseWhitespace(text).includes(collapseWhitespace(quote));

/**
 * Suggested facts, one per fact key, strongest match first. Nothing is written to a
 * record here: the caller stores the suggestions for a human to accept or dismiss.
 */
export const suggestFacts = (sources: readonly FactSource[]): FactSuggestion[] => {
  const best = new Map<FactKey, FactSuggestion>();

  const consider = (suggestion: FactSuggestion): void => {
    const current = best.get(suggestion.fact);
    if (!current || suggestion.confidence > current.confidence) best.set(suggestion.fact, suggestion);
  };

  for (const source of sources) {
    for (const pattern of [...OUTCOME_PATTERNS, ...BOOLEAN_PATTERNS]) {
      const match = pattern.match.exec(source.text);
      if (!match) continue;
      consider({
        fact: pattern.fact,
        value: pattern.value,
        quote: quoteFor(source, match),
        sourceRef: source.ref,
        confidence: pattern.confidence,
      });
    }

    for (const pattern of TEXT_PATTERNS) {
      const match = pattern.match.exec(source.text);
      if (!match?.[1]) continue;
      consider({
        fact: pattern.fact,
        value: pattern.transform(match[1]),
        quote: quoteFor(source, match),
        sourceRef: source.ref,
        confidence: pattern.confidence,
      });
    }

    for (const failure of FAILURE_MODES) {
      const match = failure.match.exec(source.text);
      if (!match) continue;
      const quote = quoteFor(source, match);
      consider({
        fact: 'failure_mode',
        value: failure.value,
        quote,
        sourceRef: source.ref,
        confidence: 0.8,
      });
      // A named failure mode is a device malfunction even when the text avoids the word.
      consider({
        fact: 'device_malfunction',
        value: true,
        quote,
        sourceRef: source.ref,
        confidence: 0.7,
      });
    }
  }

  return [...best.values()].sort((a, b) => a.fact.localeCompare(b.fact));
};

/** Drops any suggestion whose quote is not verbatim in the source it names. */
export const validateSuggestions = (
  suggestions: readonly FactSuggestion[],
  sources: readonly FactSource[],
): FactSuggestion[] => {
  const byRef = new Map(sources.map((source) => [source.ref, source.text]));
  return suggestions.filter((suggestion) => {
    const text = byRef.get(suggestion.sourceRef);
    return text !== undefined && quoteFound(suggestion.quote, text);
  });
};

export const missingRequiredFacts = (confirmed: readonly { fact: FactKey }[]): FactKey[] => {
  const have = new Set(confirmed.map((entry) => entry.fact));
  return REQUIRED_FACTS.filter((fact) => !have.has(fact));
};

export const isOutcome = (value: FactValue): value is Outcome =>
  value === 'death' || value === 'serious_injury' || value === 'malfunction' || value === 'no_harm';
