import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditEvent } from '../../src/engine/audit';
import type { ComplaintRecord } from '../../src/engine/types';

/**
 * Integration tests for services.ts against an in-memory KVS and a fake Jira.
 * They exercise the same code path a resolver runs, including the audit chain.
 */

const world = vi.hoisted(() => ({
  records: new Map<string, ComplaintRecord>(),
  audits: new Map<string, AuditEvent[]>(),
  issues: new Map<string, { key: string; summary: string; description: string; created: string; labels: string[] }>(),
  comments: new Map<string, { id: string; authorId: string; created: string; body: string }[]>(),
  labelWrites: [] as string[],
  commentsPosted: [] as string[],
  /** Issues and projects the calling user cannot browse in Jira. */
  hiddenIssues: new Set<string>(),
  hiddenProjects: new Set<string>(),
}));

vi.mock('../../src/forge/store', async () => {
  const { appendAuditEvent } = await import('../../src/engine/audit');
  return {
    readRecord: async (issueKey: string) => world.records.get(issueKey),
    writeRecord: async (record: ComplaintRecord) => {
      world.records.set(record.issueKey, structuredClone(record));
    },
    readAudit: async (issueKey: string) => world.audits.get(issueKey) ?? [],
    appendAudit: async (issueKey: string, draft: Parameters<typeof appendAuditEvent>[1]) => {
      const events = appendAuditEvent(world.audits.get(issueKey) ?? [], draft);
      world.audits.set(issueKey, events);
      return events[events.length - 1];
    },
    listRecords: async (limit = 200) => ({
      records: [...world.records.values()].slice(0, limit),
      truncated: world.records.size > limit,
    }),
  };
});

vi.mock('../../src/forge/jira', () => {
  class JiraError extends Error {
    constructor(
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  }
  return {
    JiraError,
    fetchIssue: async (issueKey: string) => {
      const issue = world.issues.get(issueKey);
      if (!issue) throw new JiraError('ISSUE_NOT_FOUND', `${issueKey} was not found.`);
      return issue;
    },
    fetchComments: async (issueKey: string) => world.comments.get(issueKey) ?? [],
    canBrowseIssue: async (issueKey: string) => !world.hiddenIssues.has(issueKey),
    browsableProjects: async (projectKeys: readonly string[]) =>
      new Set(projectKeys.filter((projectKey) => !world.hiddenProjects.has(projectKey))),
    addLabel: async (issueKey: string, label: string) => {
      world.labelWrites.push(`+${label} ${issueKey}`);
    },
    removeLabel: async (issueKey: string, label: string) => {
      world.labelWrites.push(`-${label} ${issueKey}`);
    },
    addComment: async (issueKey: string) => {
      world.commentsPosted.push(issueKey);
      return '1';
    },
  };
});

const services = await import('../../src/services');

const asOf = '2026-06-17';
const issueKey = 'CC-900';

const seedIssue = () => {
  world.issues.set(issueKey, {
    key: issueKey,
    summary: 'Occlusion alarm failed during transfusion',
    description: [
      'Field service call on 2026-06-01.',
      'Product: InfuLine infusion pump',
      'Model: IL-40',
      'Lot LOT-2026-0601',
      'The occlusion alarm failed and the patient was hospitalised with a serious injury.',
    ].join('\n'),
    created: '2026-06-11T09:00:00.000Z',
    labels: [],
  });
};

const start = () =>
  services.startComplaint(
    { issueKey, intake: { jurisdictions: ['US'], product: 'InfuLine', summary: 'Occlusion alarm failed' } },
    { accountId: 'person-1' },
  );

const confirmOutcomeAndMalfunction = () =>
  services.confirmFacts(
    {
      issueKey,
      facts: [
        {
          fact: 'outcome',
          value: 'serious_injury',
          quote: 'The occlusion alarm failed and the patient was hospitalised with a serious injury.',
          sourceRef: 'description',
        },
        {
          fact: 'device_malfunction',
          value: true,
          quote: 'The occlusion alarm failed and the patient was hospitalised with a serious injury.',
          sourceRef: 'description',
        },
      ],
    },
    { accountId: 'person-1' },
  );

beforeEach(() => {
  // "Today" on the server is the demo anchor; the simulated date only moves the view.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${asOf}T12:00:00.000Z`));
  world.records.clear();
  world.audits.clear();
  world.issues.clear();
  world.comments.clear();
  world.labelWrites.length = 0;
  world.commentsPosted.length = 0;
  world.hiddenIssues.clear();
  world.hiddenProjects.clear();
  seedIssue();
});

describe('startComplaint', () => {
  it('creates one record with provisional clocks and an audit event', async () => {
    const result = await start();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const record = result.data.record;
    expect(record.issueKey).toBe(issueKey);
    expect(record.awareness.claimedDate).toBe('2026-06-11');
    expect(record.clocks).toHaveLength(1);
    expect(record.clocks[0].ruleId).toBe('US_803_53_WORKDAY');
    expect(record.clocks[0].state).toBe('provisional');
    expect(record.readiness.items).toHaveLength(6);
    expect(world.audits.get(issueKey)?.map((event) => event.action)).toEqual(['RECORD_CREATED']);
  });

  it('returns the existing record instead of creating a second one', async () => {
    await start();
    const again = await start();
    expect(again.ok && again.data.record.createdAt).toBe((await start()).ok ? world.records.get(issueKey)?.createdAt : '');
    expect(world.audits.get(issueKey)).toHaveLength(1);
  });

  it('rejects a missing jurisdiction', async () => {
    const result = await services.startComplaint({ issueKey, intake: {} }, { accountId: 'person-1' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('INVALID_INPUT');
  });

  it('rejects an issue key that is not a Jira key', async () => {
    const result = await services.startComplaint({ issueKey: '../../etc/passwd', intake: { jurisdictions: ['US'] } });
    expect(result.ok).toBe(false);
  });

  it('reports a missing issue rather than writing a record', async () => {
    const result = await services.startComplaint({ issueKey: 'NOPE-1', intake: { jurisdictions: ['US'] } });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('ISSUE_NOT_FOUND');
    expect(world.records.size).toBe(0);
  });
});

describe('awareness', () => {
  it('finds the earlier date in the issue text', async () => {
    await start();
    const result = await services.getAwarenessCandidates({ issueKey });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.candidates[0].date).toBe('2026-06-01');
    expect(result.data.candidates[0].recommended).toBe(true);
    expect(result.data.candidates[0].quote).toContain('Field service call');
  });

  it('rejects a later date with no reason', async () => {
    await start();
    const result = await services.setAwareness({ issueKey, date: '2026-06-10', reason: '' }, { accountId: 'person-1' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('REASON_REQUIRED');
  });

  it('accepts a later date with a reason and keeps it on the record', async () => {
    await start();
    const result = await services.setAwareness(
      { issueKey, date: '2026-06-10', reason: 'The 1 June call was a different device.', sourceRef: 'comment-1' },
      { accountId: 'person-1' },
    );
    expect(result.ok).toBe(true);
    const stored = world.records.get(issueKey);
    expect(stored?.awareness.effectiveDate).toBe('2026-06-10');
    expect(stored?.awareness.reason).toBe('The 1 June call was a different device.');
  });

  it('accepts the earliest evidence without a reason and recomputes the clock', async () => {
    await start();
    const result = await services.setAwareness({ issueKey, date: '2026-06-01', reason: '' }, { accountId: 'person-1' });
    expect(result.ok).toBe(true);
    const stored = world.records.get(issueKey);
    expect(stored?.clocks[0].basisDate).toBe('2026-06-01');
    expect(stored?.clocks[0].state).toBe('provisional');
  });

  it('rejects a malformed date', async () => {
    await start();
    const result = await services.setAwareness({ issueKey, date: '01/06/2026' }, { accountId: 'person-1' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('DATE_INVALID');
  });
});

describe('facts', () => {
  it('suggests facts with verbatim quotes', async () => {
    await start();
    const result = await services.getFactSuggestions({ issueKey });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const model = result.data.suggestions.find((suggestion) => suggestion.fact === 'model');
    expect(model?.value).toBe('IL-40');
    expect(model?.quote).toContain('Model: IL-40');
  });

  it('rejects a quote that is not in the issue', async () => {
    await start();
    const result = await services.confirmFacts(
      { issueKey, facts: [{ fact: 'outcome', value: 'death', quote: 'the patient died', sourceRef: 'description' }] },
      { accountId: 'person-1' },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('QUOTE_NOT_FOUND');
    expect(world.records.get(issueKey)?.facts).toHaveLength(0);
  });

  it('rejects a source the issue does not have', async () => {
    await start();
    const result = await services.confirmFacts(
      { issueKey, facts: [{ fact: 'outcome', value: 'death', quote: 'x', sourceRef: 'comment-999' }] },
      { accountId: 'person-1' },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('QUOTE_NOT_FOUND');
  });

  it('stores confirmed facts with who confirmed them', async () => {
    await start();
    const result = await confirmOutcomeAndMalfunction();
    expect(result.ok).toBe(true);
    const facts = world.records.get(issueKey)?.facts ?? [];
    expect(facts.map((fact) => fact.fact)).toEqual(['device_malfunction', 'outcome']);
    expect(facts[0].confirmedBy).toBe('person-1');
  });
});

describe('determination', () => {
  it('refuses to run before the required facts are confirmed', async () => {
    await start();
    const result = await services.runDetermination({ issueKey }, { accountId: 'person-1' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('FACTS_INCOMPLETE');
    expect(result.error.message).toContain('outcome');
  });

  it('produces confirmed clocks and a trace', async () => {
    await start();
    await confirmOutcomeAndMalfunction();
    const result = await services.runDetermination({ issueKey }, { accountId: 'person-1' });
    expect(result.ok).toBe(true);
    const stored = world.records.get(issueKey);
    expect(stored?.determination.outcome).toBe('reportable');
    expect(stored?.clocks.every((clock) => clock.state === 'confirmed')).toBe(true);
    expect(stored?.determination.trace.length).toBeGreaterThan(0);
  });

  it('adds a supplemental clock when new information is recorded', async () => {
    await start();
    await confirmOutcomeAndMalfunction();
    await services.runDetermination({ issueKey }, { accountId: 'person-1' });
    const before = world.records.get(issueKey)?.clocks.length ?? 0;

    const result = await services.recordNewInfo(
      { issueKey, date: '2026-06-15', note: 'Supplier confirmed a firmware defect.' },
      { accountId: 'person-1' },
    );
    expect(result.ok).toBe(true);
    const clocks = world.records.get(issueKey)?.clocks ?? [];
    expect(clocks.length).toBe(before + 1);
    const supplemental = clocks.find((clock) => clock.ruleId === 'US_803_56_SUPPLEMENTAL');
    expect(supplemental?.basisDate).toBe('2026-06-15');
  });

  it('rejects new information with no note', async () => {
    await start();
    const result = await services.recordNewInfo({ issueKey, date: '2026-06-15', note: '' }, { accountId: 'person-1' });
    expect(result.ok).toBe(false);
  });
});

describe('filing', () => {
  it('records a filing once for the same clock and date', async () => {
    await start();
    await confirmOutcomeAndMalfunction();
    await services.runDetermination({ issueKey }, { accountId: 'person-1' });
    const clockId = world.records.get(issueKey)?.clocks[0].id as string;

    await services.markFiled({ issueKey, clockId, filedAt: '2026-06-15', reference: 'MDR-1' }, { accountId: 'person-1' });
    const again = await services.markFiled({ issueKey, clockId, filedAt: '2026-06-15', reference: 'MDR-1' }, { accountId: 'person-1' });

    expect(again.ok).toBe(true);
    const stored = world.records.get(issueKey);
    expect(stored?.filings).toHaveLength(1);
    expect(stored?.clocks[0].filedAt).toBe('2026-06-15');
  });

  it('rejects an unknown clock', async () => {
    await start();
    const result = await services.markFiled({ issueKey, clockId: 'US:US_803_50_CALENDAR', filedAt: '2026-06-15' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('CLOCK_NOT_FOUND');
  });
});

describe('read models', () => {
  it('returns a view for the panel', async () => {
    await start();
    await confirmOutcomeAndMalfunction();
    await services.runDetermination({ issueKey }, { accountId: 'person-1' });
    const result = await services.getComplaint({ issueKey, asOf });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.view.issueKey).toBe(issueKey);
    expect(result.data.view.worstUrgency).toBe('on-track');
    expect(result.data.view.readiness.total).toBe(6);
  });

  it('exports the record as Markdown with the safety wording', async () => {
    await start();
    const result = await services.exportRecord({ issueKey, asOf });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.markdown).toContain(`# Complaint ${issueKey}`);
    expect(result.data.markdown).toContain('Decision support - requires human review and approval.');
  });

  it('falls back to the demo dataset on an empty site', async () => {
    const result = await services.getBoard({ asOf });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.demo).toBe(true);
    expect(result.data.complaints).toHaveLength(12);
    expect(result.data.tiles.breached).toBe(2);
  });

  it('ages the demo clocks when the date is simulated forward (REQ-016, SPEC §9 D-04)', async () => {
    const urgencyOf = async (simulated: string, key: string) => {
      const board = await services.getBoard({ asOf: simulated });
      if (!board.ok) throw new Error(board.error.message);
      return board.data.complaints.find((view) => view.issueKey === key)?.worstUrgency;
    };
    expect(await urgencyOf(asOf, 'CC-104')).toBe('watch');
    expect(await urgencyOf('2026-06-22', 'CC-104')).toBe('warning');
    expect(await urgencyOf('2026-06-27', 'CC-104')).toBe('critical');
    expect(await urgencyOf('2026-07-07', 'CC-104')).toBe('breached');
  });

  it('ages the demo answers in Rovo the same way', async () => {
    const result = await services.rovoGetComplaintClock({ issueKey: 'CC-104', asOf: '2026-06-27' });
    expect(result.ok && (result.data as { worstUrgency: string }).worstUrgency).toBe('critical');
  });

  it('badges each repeat-failure cluster on the board (REQ-011, SPEC §9)', async () => {
    const board = await services.getBoard({ asOf });
    expect(board.ok).toBe(true);
    if (!board.ok) return;
    const sizes = Object.fromEntries(board.data.complaints.map((view) => [view.issueKey, view.clusterSize]));
    expect([sizes['CC-105'], sizes['CC-109'], sizes['CC-111']]).toEqual([3, 3, 3]);
    expect([sizes['CC-103'], sizes['CC-112']]).toEqual([2, 2]);
    expect([sizes['CC-101'], sizes['CC-102'], sizes['CC-110']]).toEqual([1, 1, 1]);
  });

  it('uses live records once a complaint exists', async () => {
    await start();
    const result = await services.getBoard({ asOf });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.demo).toBe(false);
    expect(result.data.complaints.map((view) => view.issueKey)).toEqual([issueKey]);
  });
});

describe('readiness', () => {
  it('ticks a readiness item and records it in the audit trail', async () => {
    await start();
    const result = await services.updateReadiness(
      { issueKey, items: [{ id: 'investigation', done: true }] },
      { accountId: 'person-1' },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const item = result.data.record.readiness.items.find((entry) => entry.id === 'investigation');
    expect(item?.done).toBe(true);
    expect(world.audits.get(issueKey)?.map((event) => event.action)).toEqual([
      'RECORD_CREATED',
      'READINESS_UPDATED',
    ]);
  });

  it('stores the investigation ETA and offers the file-early option when it lands after the deadline', async () => {
    await start();
    await confirmOutcomeAndMalfunction();
    await services.runDetermination({ issueKey }, { accountId: 'person-1' });
    const result = await services.updateReadiness(
      { issueKey, items: [{ id: 'investigation', done: false }], investigationEta: '2026-08-01' },
      { accountId: 'person-1' },
    );
    expect(result.ok).toBe(true);

    const view = await services.getComplaint({ issueKey, asOf });
    expect(view.ok).toBe(true);
    if (!view.ok) return;
    expect(view.data.view.investigationEta).toBe('2026-08-01');
    expect(view.data.view.readiness.options.join(' ')).toContain('partial initial report');
  });

  it('rejects an unknown readiness item and a malformed ETA', async () => {
    await start();
    const unknown = await services.updateReadiness({ issueKey, items: [{ id: 'nope', done: true }] });
    expect(unknown.ok).toBe(false);

    const eta = await services.updateReadiness({ issueKey, investigationEta: '2026-13-01' });
    expect(eta.ok).toBe(false);
    if (eta.ok) return;
    expect(eta.error.code).toBe('DATE_INVALID');
  });
});

describe('audit', () => {
  it('verifies the chain after a full workflow', async () => {
    await start();
    await services.setAwareness({ issueKey, date: '2026-06-01', reason: '' }, { accountId: 'person-1' });
    await confirmOutcomeAndMalfunction();
    await services.runDetermination({ issueKey }, { accountId: 'person-1' });
    const clockId = world.records.get(issueKey)?.clocks[0].id as string;
    await services.markFiled({ issueKey, clockId, filedAt: asOf }, { accountId: 'person-1' });

    const result = await services.verifyAudit({ issueKey });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.valid).toBe(true);
    expect(result.data.checked).toBe(5);
  });

  it('reports where a tampered event breaks the chain', async () => {
    await start();
    await services.setAwareness({ issueKey, date: '2026-06-01', reason: '' }, { accountId: 'person-1' });
    const events = world.audits.get(issueKey) as AuditEvent[];
    events[1] = { ...events[1], detail: { date: '2026-05-01' } };

    const result = await services.verifyAudit({ issueKey });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.valid).toBe(false);
    expect(result.data.brokenAt).toBe(2);
  });
});

describe('escalation job (REQ-012)', () => {
  const escalate = (asOfValue: string) => services.runEscalationNow({ asOf: asOfValue });

  it('posts one comment and one label per level change and none on the second run (E-01)', async () => {
    await start();
    await confirmOutcomeAndMalfunction();
    await services.runDetermination({ issueKey }, { accountId: 'person-1' });

    const first = await escalate('2026-07-10');
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.data.sent).toHaveLength(1);
    expect(first.data.sent[0].level).toBe('critical');
    expect(world.commentsPosted).toEqual([issueKey]);
    expect(world.labelWrites).toContain(`+cc-critical ${issueKey}`);

    const second = await escalate('2026-07-10');
    expect(second.ok && second.data.sent).toHaveLength(0);
    expect(world.commentsPosted).toHaveLength(1);

    const audit = world.audits.get(issueKey)?.map((event) => event.action) ?? [];
    expect(audit).toContain('ESCALATION_SENT');
    expect(audit.filter((action) => action === 'ESCALATION_SENT')).toHaveLength(1);
  });

  it('removes the old label when a clock gets worse', async () => {
    await start();
    await confirmOutcomeAndMalfunction();
    await services.runDetermination({ issueKey }, { accountId: 'person-1' });
    await escalate('2026-07-10');
    const worse = await escalate('2026-07-20');
    expect(worse.ok && worse.data.sent[0].level).toBe('breached');
    expect(world.labelWrites).toContain(`-cc-critical ${issueKey}`);
    expect(world.labelWrites).toContain(`+cc-breached ${issueKey}`);
  });

  it('does nothing while the complaint is still provisional', async () => {
    await start();
    const run = await escalate('2026-08-01');
    expect(run.ok && run.data.sent).toHaveLength(0);
    expect(world.commentsPosted).toHaveLength(0);
  });

  it('labels the issue cc-complaint when the record starts', async () => {
    await start();
    expect(world.labelWrites).toContain(`+cc-complaint ${issueKey}`);
  });
});

describe('Rovo actions (REQ-015)', () => {
  it('answers from the demo dataset when the site has no records', async () => {
    const result = await services.rovoGetComplaintClock({ issueKey: 'CC-108', asOf });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const data = result.data as { demo: boolean; worstUrgency: string; clocks: { urgency: string }[] };
    expect(data.demo).toBe(true);
    expect(data.worstUrgency).toBe('critical');
    expect(data.clocks[0].urgency).toBe('critical');
  });

  it('states whether each clock counts work days or calendar days, so the agent never guesses', async () => {
    const clocksOf = async (key: string) => {
      const result = await services.rovoGetComplaintClock({ issueKey: key, asOf });
      if (!result.ok) throw new Error(result.error.message);
      return (result.data as { clocks: { window: string }[] }).clocks;
    };
    expect((await clocksOf('CC-108'))[0].window).toBe('5 work days (weekends and US federal holidays do not count)');
    expect((await clocksOf('CC-104'))[0].window).toBe('30 calendar days');
  });

  it('cites the rule and window behind every deadline in the at-risk list', async () => {
    const result = await services.rovoListClocksAtRisk({ asOf, withinDays: '3' });
    if (!result.ok) throw new Error(result.error.message);
    const { complaints } = result.data as { complaints: { issueKey: string; citation: string; window: string }[] };
    expect(complaints.find((entry) => entry.issueKey === 'CC-108')).toMatchObject({
      citation: '21 CFR 803.53',
      window: '5 work days (weekends and US federal holidays do not count)',
    });
    expect(complaints.every((entry) => entry.citation && entry.window)).toBe(true);
  });

  it('labels synthetic answers in words and never labels a live one', async () => {
    const demo = await services.rovoGetComplaintClock({ issueKey: 'CC-108', asOf });
    expect(JSON.stringify(demo)).toContain('Synthetic demo data');
    await start();
    const live = await services.rovoGetComplaintClock({ issueKey, asOf });
    expect(JSON.stringify(live)).not.toContain('Synthetic demo data');
  });

  it('says how to create a record instead of inventing a deadline', async () => {
    const result = await services.rovoGetComplaintClock({ issueKey: 'CC-404', asOf });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(JSON.stringify(result.data)).toContain('Start complaint record');
    expect(JSON.stringify(result.data)).not.toContain('due');
  });

  it('lists only complaints that are warning or worse inside the horizon', async () => {
    const result = await services.rovoListClocksAtRisk({ asOf, horizonDays: '3' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const data = result.data as { total: number; demo: boolean; complaints: { issueKey: string; worstUrgency: string; remainingDays: number }[] };
    expect(data.demo).toBe(true);
    expect(data.complaints.map((entry) => entry.issueKey)).toEqual(expect.arrayContaining(['CC-101', 'CC-102', 'CC-108', 'CC-111', 'CC-112']));
    expect(data.complaints.every((entry) => ['warning', 'critical', 'breached'].includes(entry.worstUrgency))).toBe(true);
    expect(data.complaints.every((entry) => entry.remainingDays <= 3)).toBe(true);
  });

  it('returns the gaps that block filing with the reason for each', async () => {
    const result = await services.rovoGetBlockingGaps({ issueKey: 'CC-112', asOf });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const data = result.data as { complete: boolean; gaps: { id: string; why: string }[] };
    expect(data.complete).toBe(false);
    expect(data.gaps.map((gap) => gap.id)).toContain('investigation');
    expect(data.gaps.every((gap) => gap.why.length > 0)).toBe(true);
  });

  it('returns the record with facts, quotes and the determination outcome', async () => {
    const result = await services.rovoGetComplaintRecord({ issueKey: 'CC-104', asOf });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const data = result.data as { facts: { quote: string }[]; determination: { reportable: boolean } };
    expect(data.facts.length).toBeGreaterThan(0);
    expect(data.facts[0].quote.length).toBeGreaterThan(0);
    expect(data.determination.reportable).toBe(true);
  });

  it('reads the live record once one exists', async () => {
    await start();
    await confirmOutcomeAndMalfunction();
    const result = await services.rovoGetComplaintClock({ issueKey, asOf });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const data = result.data as { demo: boolean; clocks: { state: string }[] };
    expect(data.demo).toBe(false);
    expect(data.clocks[0].state).toBe('provisional');
  });
});

describe('demo awareness preview (REQ-004, REQ-016)', () => {
  it('tightens the example clock without saving anything', async () => {
    const before = await services.previewAwareness({ issueKey: 'CC-108', date: '2026-06-11', asOf });
    expect(before.ok && before.data.view.worstUrgency).toBe('critical');

    const after = await services.previewAwareness({ issueKey: 'CC-108', date: '2026-05-30', asOf });
    expect(after.ok).toBe(true);
    if (!after.ok) return;
    expect(after.data.view.worstUrgency).toBe('breached');
    expect(after.data.view.awareness.effectiveDate).toBe('2026-05-30');
    expect(world.records.size).toBe(0);
    expect(world.audits.size).toBe(0);
  });

  it('refuses a preview when a real record exists', async () => {
    await start();
    const result = await services.previewAwareness({ issueKey, date: '2026-06-01', asOf });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('INVALID_INPUT');
  });

  it('rejects a malformed date', async () => {
    const result = await services.previewAwareness({ issueKey: 'CC-108', date: '30 May', asOf });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('DATE_INVALID');
  });
});

describe('record comment (REQ-014)', () => {
  it('posts once and stays quiet until the record changes', async () => {
    await start();
    const first = await services.postRecordComment({ issueKey, asOf }, { accountId: 'person-1' });
    expect(first.ok && first.data.posted).toBe(true);
    const second = await services.postRecordComment({ issueKey, asOf }, { accountId: 'person-1' });
    expect(second.ok && second.data.posted).toBe(false);

    await confirmOutcomeAndMalfunction();
    const third = await services.postRecordComment({ issueKey, asOf }, { accountId: 'person-1' });
    expect(third.ok && third.data.posted).toBe(true);
    expect(world.audits.get(issueKey)?.filter((event) => event.action === 'RECORD_POSTED')).toHaveLength(2);
  });
});

describe('issue access (SPEC §7.2 access rule)', () => {
  it('does not show a record to someone who cannot browse its issue', async () => {
    await start();
    world.hiddenIssues.add(issueKey);
    for (const call of [services.getComplaint, services.getRecord, services.verifyAudit, services.exportRecord, services.getReadiness]) {
      const result = await call({ issueKey, asOf });
      expect(result.ok, call.name).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('NOT_FOUND');
    }
  });

  it('does not let someone who cannot browse an issue change its record', async () => {
    await start();
    const clockId = world.records.get(issueKey)?.clocks[0].id ?? '';
    const auditBefore = world.audits.get(issueKey)?.length;
    world.hiddenIssues.add(issueKey);

    const attempts = [
      services.markFiled({ issueKey, clockId, filedAt: asOf, reference: 'X' }, { accountId: 'intruder' }),
      services.updateReadiness({ issueKey, items: [{ id: 'investigation', done: true }] }, { accountId: 'intruder' }),
      services.recordNewInfo({ issueKey, date: asOf, note: 'x' }, { accountId: 'intruder' }),
      services.postRecordComment({ issueKey, asOf }, { accountId: 'intruder' }),
    ];
    for (const result of await Promise.all(attempts)) {
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('NOT_FOUND');
    }
    expect(world.audits.get(issueKey)?.length).toBe(auditBefore);
    expect(world.records.get(issueKey)?.clocks[0].filedAt).toBeUndefined();
    expect(world.commentsPosted).toHaveLength(0);
  });

  it('leaves complaints in projects the reader cannot browse off the board', async () => {
    await start();
    world.issues.set('QA-7', { key: 'QA-7', summary: 'Seal failure', description: '', created: '2026-06-11T09:00:00.000Z', labels: [] });
    await services.startComplaint({ issueKey: 'QA-7', intake: { jurisdictions: ['EU'] } }, { accountId: 'person-1' });
    world.hiddenProjects.add('QA');

    const board = await services.getBoard({ asOf });
    expect(board.ok).toBe(true);
    if (!board.ok) return;
    expect(board.data.demo).toBe(false);
    expect(board.data.complaints.map((view) => view.issueKey)).toEqual([issueKey]);
    expect(board.data.tiles.total).toBe(1);
  });

  it('keeps a hidden live record out of Rovo answers', async () => {
    await start();
    world.hiddenIssues.add(issueKey);
    const result = await services.rovoGetComplaintClock({ issueKey, asOf });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(JSON.stringify(result.data)).not.toContain('clocks');
    expect(JSON.stringify(result.data)).toContain('No complaint record exists');
  });

  it('keeps complaints in hidden projects out of the at-risk list', async () => {
    await start();
    await confirmOutcomeAndMalfunction();
    await services.runDetermination({ issueKey }, { accountId: 'person-1' });
    world.hiddenProjects.add('CC');
    const result = await services.rovoListClocksAtRisk({ asOf: '2026-07-10', horizonDays: '30' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const data = result.data as { total: number; demo: boolean };
    expect(data.demo).toBe(false);
    expect(data.total).toBe(0);
  });

  it('still answers from the synthetic dataset, which belongs to no project', async () => {
    world.hiddenIssues.add('CC-108');
    const result = await services.rovoGetComplaintClock({ issueKey: 'CC-108', asOf });
    expect(result.ok && (result.data as { demo: boolean }).demo).toBe(true);
  });
});
