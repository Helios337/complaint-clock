import { describe, expect, it } from 'vitest';
import { extractAwarenessCandidates } from '../../src/engine/awareness';

const createdAt = '2026-03-15T09:00:00.000Z';

describe('awareness archaeologist', () => {
  it('A-01 finds an ISO date and quotes the containing sentence', () => {
    const candidates = extractAwarenessCandidates(
      [
        {
          ref: 'comment-10412',
          text: 'Spoke with the customer on 2026-02-10, they reported the pump stopped. Follow-up booked.',
        },
      ],
      createdAt,
    );
    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({
      date: '2026-02-10',
      quote: 'Spoke with the customer on 2026-02-10, they reported the pump stopped.',
      sourceRef: 'comment-10412',
      ambiguous: false,
      recommended: true,
    });
  });

  it('A-02 returns both readings for an ambiguous numeric date and never recommends it', () => {
    const candidates = extractAwarenessCandidates(
      [{ ref: 'description', text: 'The field engineer reported on 03/04/2026 that the alarm failed.' }],
      createdAt,
    );
    expect(candidates).toHaveLength(1);
    const [candidate] = candidates;
    expect(candidate.ambiguous).toBe(true);
    expect(candidate.readings).toEqual(['2026-03-04', '2026-04-03']);
    expect(candidate.date).toBe('2026-03-04');
    expect(candidate.recommended).toBeUndefined();
  });

  it('A-03 discards a candidate later than the issue creation date and orders the rest', () => {
    const candidates = extractAwarenessCandidates(
      [
        { ref: 'description', text: 'Unit failed on 2026-03-01 during a ward round.' },
        { ref: 'comment-1', text: 'Nurse called it in on 2026-02-01, before the report was written.' },
        { ref: 'comment-2', text: 'Routine review scheduled for 2026-04-01.' },
      ],
      createdAt,
    );
    expect(candidates.map((candidate) => candidate.date)).toEqual(['2026-02-01', '2026-03-01']);
    expect(candidates.map((candidate) => candidate.sourceRef)).toEqual(['comment-1', 'description']);
    expect(candidates[0].recommended).toBe(true);
    expect(candidates[1].recommended).toBeUndefined();
  });

  it('reads written month names in both orders', () => {
    const candidates = extractAwarenessCandidates(
      [
        { ref: 'description', text: 'Reported 4 Mar 2026 by the ward.' },
        { ref: 'comment-1', text: 'Logged March 9, 2026 by support.' },
      ],
      createdAt,
    );
    expect(candidates.map((candidate) => candidate.date)).toEqual(['2026-03-04', '2026-03-09']);
  });

  it('treats an impossible date as no date at all', () => {
    expect(
      extractAwarenessCandidates([{ ref: 'description', text: 'Seen on 2026-02-30.' }], createdAt),
    ).toEqual([]);
  });

  it('keeps several dates from one comment as separate candidates', () => {
    const candidates = extractAwarenessCandidates(
      [
        {
          ref: 'comment-9',
          text: 'First call 2026-01-20. Second call 2026-01-22. Both describe the same occlusion.',
        },
      ],
      createdAt,
    );
    expect(candidates.map((candidate) => candidate.date)).toEqual(['2026-01-20', '2026-01-22']);
    expect(candidates[0].quote).toBe('First call 2026-01-20.');
  });

  it('prefers the earliest unambiguous candidate when an ambiguous one is earlier', () => {
    const candidates = extractAwarenessCandidates(
      [
        { ref: 'comment-1', text: 'Reported on 03/04/2026 by the ward.' },
        { ref: 'comment-2', text: 'Engineer visit logged 2026-03-11.' },
      ],
      createdAt,
    );
    expect(candidates[0].ambiguous).toBe(true);
    expect(candidates.find((candidate) => candidate.recommended)?.date).toBe('2026-03-11');
  });
});
