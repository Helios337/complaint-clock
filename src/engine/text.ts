/**
 * Text helpers shared by the Awareness Archaeologist and the fact extractor.
 * Pure functions over strings, so quotes can be checked without touching Jira.
 */

export const collapseWhitespace = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** The sentence around a match, trimmed, including the closing punctuation. */
export const sentenceAround = (text: string, start: number, end: number): string => {
  const boundary = /[.!?\n]/;
  let from = start;
  while (from > 0 && !boundary.test(text[from - 1])) from -= 1;
  let to = end;
  while (to < text.length && !boundary.test(text[to])) to += 1;
  if (to < text.length) to += 1;
  return collapseWhitespace(text.slice(from, to));
};
