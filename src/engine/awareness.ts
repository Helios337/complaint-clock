/**
 * Awareness Archaeologist (REQ-004). Finds dates in the issue text that may predate
 * the date someone wrote down, quotes the evidence and never changes the record
 * itself. A human accepts a candidate, with a reason.
 */

import { isIsoDate, toEpochDay } from './dates';
import { sentenceAround } from './text';
import type { AwarenessCandidate } from './types';

export interface AwarenessSource {
  /** A comment id, or `description`. */
  ref: string;
  text: string;
}

const MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];

const pad = (value: number): string => String(value).padStart(2, '0');

const isoOf = (year: number, month: number, day: number): string | undefined => {
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const iso = `${year}-${pad(month)}-${pad(day)}`;
  if (!isIsoDate(iso)) return undefined;
  try {
    toEpochDay(iso);
    return iso;
  } catch {
    return undefined;
  }
};

const monthIndex = (token: string): number =>
  MONTHS.indexOf(token.slice(0, 3).toLowerCase()) + 1;

interface Hit {
  start: number;
  end: number;
  date: string;
  ambiguous: boolean;
  readings?: string[];
}

const ISO_PATTERN = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
const DAY_MONTH_YEAR = /\b(\d{1,2})[\s-]+([A-Za-z]{3,9})\.?[\s,-]+(\d{4})\b/g;
const MONTH_DAY_YEAR = /\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/g;
const NUMERIC = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g;

const hitsIn = (text: string): Hit[] => {
  const hits: Hit[] = [];
  const overlaps = (start: number, end: number): boolean =>
    hits.some((hit) => start < hit.end && end > hit.start);

  for (const match of text.matchAll(ISO_PATTERN)) {
    const date = isoOf(Number(match[1]), Number(match[2]), Number(match[3]));
    if (!date) continue;
    hits.push({ start: match.index ?? 0, end: (match.index ?? 0) + match[0].length, date, ambiguous: false });
  }

  for (const match of text.matchAll(DAY_MONTH_YEAR)) {
    const month = monthIndex(match[2]);
    if (month === 0) continue;
    const date = isoOf(Number(match[3]), month, Number(match[1]));
    if (!date) continue;
    const start = match.index ?? 0;
    if (overlaps(start, start + match[0].length)) continue;
    hits.push({ start, end: start + match[0].length, date, ambiguous: false });
  }

  for (const match of text.matchAll(MONTH_DAY_YEAR)) {
    const month = monthIndex(match[1]);
    if (month === 0) continue;
    const date = isoOf(Number(match[3]), month, Number(match[2]));
    if (!date) continue;
    const start = match.index ?? 0;
    if (overlaps(start, start + match[0].length)) continue;
    hits.push({ start, end: start + match[0].length, date, ambiguous: false });
  }

  for (const match of text.matchAll(NUMERIC)) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    const year = Number(match[3]);
    const asMonthDay = isoOf(year, first, second);
    const asDayMonth = isoOf(year, second, first);
    if (!asMonthDay && !asDayMonth) continue;
    const start = match.index ?? 0;
    if (overlaps(start, start + match[0].length)) continue;
    if (asMonthDay && asDayMonth && asMonthDay !== asDayMonth) {
      const readings = [asMonthDay, asDayMonth].sort();
      hits.push({ start, end: start + match[0].length, date: readings[0], ambiguous: true, readings });
    } else {
      hits.push({
        start,
        end: start + match[0].length,
        date: (asMonthDay ?? asDayMonth) as string,
        ambiguous: false,
      });
    }
  }

  return hits.sort((a, b) => a.start - b.start);
};

/**
 * Candidate awareness dates, earliest first. Dates after the issue was created are
 * dropped: awareness cannot postdate the record that reports it.
 * Ambiguous numeric dates are returned with both readings and never recommended.
 */
export const extractAwarenessCandidates = (
  sources: readonly AwarenessSource[],
  createdAt: string,
): AwarenessCandidate[] => {
  const created = createdAt.slice(0, 10);
  const seen = new Set<string>();
  const candidates: AwarenessCandidate[] = [];

  for (const source of sources) {
    for (const hit of hitsIn(source.text)) {
      if (hit.date > created) continue;
      const quote = sentenceAround(source.text, hit.start, hit.end);
      const key = `${hit.date}|${source.ref}|${quote}`;
      if (seen.has(key)) continue;
      seen.add(key);
      candidates.push({
        date: hit.date,
        quote,
        sourceRef: source.ref,
        ambiguous: hit.ambiguous,
        ...(hit.readings ? { readings: hit.readings } : {}),
      });
    }
  }

  candidates.sort((a, b) => a.date.localeCompare(b.date) || a.sourceRef.localeCompare(b.sourceRef));

  const recommended = candidates.find((candidate) => !candidate.ambiguous);
  if (recommended) recommended.recommended = true;

  return candidates;
};
