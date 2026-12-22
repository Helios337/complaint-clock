/**
 * The complaint record lifecycle: start, awareness, facts, determination, filing,
 * new information and readiness. Every mutation appends one audit event (SPEC §4.8).
 */

import { extractAwarenessCandidates } from '../engine/awareness';
import { isIsoDate } from '../engine/dates';
import { isOutcome, missingRequiredFacts, quoteFound, suggestFacts, validateSuggestions } from '../engine/facts';
import { baseReadiness } from '../engine/readiness';
import type { ComplaintRecord, ConfirmedFact, FactKey, FactValue, Jurisdiction } from '../engine/types';
import * as jira from '../forge/jira';
import * as store from '../forge/store';
import { loadRecord } from './access';
import { applyDecision, decide, provisionalClocks, recomputeClocks, sourcesFor } from './recordModel';
import {
  actorOf,
  asRecord,
  asText,
  dateOr,
  fail,
  guard,
  ISSUE_KEY,
  nowIso,
  ok,
  todayIso,
  type ApiResult,
  type CallerContext,
} from './result';

type RecordResult = Promise<ApiResult<{ record: ComplaintRecord }>>;

const intakeOf = (raw: unknown, issue: jira.IssueText): ComplaintRecord['intake'] => {
  const intake = asRecord(raw);
  const jurisdictions = Array.isArray(intake.jurisdictions)
    ? intake.jurisdictions.filter((value): value is Jurisdiction => value === 'US' || value === 'EU')
    : [];
  return {
    product: asText(intake.product),
    model: asText(intake.model),
    lot: asText(intake.lot),
    reportedBy: asText(intake.reportedBy),
    countryOfIncident: asText(intake.countryOfIncident),
    jurisdictions: [...new Set(jurisdictions)],
    summary: asText(intake.summary, issue.summary),
    patientImpact: asText(intake.patientImpact),
  };
};

const STRING_FACTS: readonly FactKey[] = ['product', 'model', 'lot', 'failure_mode'];
const validFactValue = (fact: FactKey, value: unknown): value is FactValue => {
  if (fact === 'outcome') return typeof value === 'string' && isOutcome(value);
  if (STRING_FACTS.includes(fact)) return typeof value === 'string' && value.trim().length > 0;
  return typeof value === 'boolean';
};

export const startComplaint = async (payload: unknown, context?: CallerContext): RecordResult =>
  guard(async () => {
    const input = asRecord(payload);
    const issueKey = asText(input.issueKey);
    if (!ISSUE_KEY.test(issueKey)) return fail('INVALID_INPUT', 'A Jira issue key is required.');

    // Read as the caller first: a person who cannot see the issue cannot start or read its record.
    const issue = await jira.fetchIssue(issueKey);
    const existing = await store.readRecord(issueKey);
    if (existing) return ok({ record: existing });

    const intake = intakeOf(input.intake, issue);
    if (intake.jurisdictions.length === 0) return fail('INVALID_INPUT', 'Choose at least one jurisdiction: US or EU.');

    const at = nowIso();
    const requested = asText(input.awarenessDate);
    if (requested && !isIsoDate(requested)) return fail('DATE_INVALID', 'The awareness date must be a calendar date.');
    const createdDate = issue.created.slice(0, 10);
    const claimedDate = requested || (isIsoDate(createdDate) ? createdDate : todayIso());
    const actor = actorOf(context);

    const record: ComplaintRecord = {
      issueKey,
      createdAt: at,
      createdBy: actor,
      demo: false,
      intake,
      awareness: {
        claimedDate,
        effectiveDate: claimedDate,
        reason: 'Seeded from the issue creation date.',
        sourceRef: 'issue',
        setBy: actor,
        setAt: at,
      },
      evidence: [],
      facts: [],
      suggestions: [],
      determination: { ranAt: '', ranBy: '', outcome: 'not_reportable', reportable: false, clocks: [], trace: [] },
      clocks: provisionalClocks(intake.jurisdictions, claimedDate),
      readiness: { items: baseReadiness(), lastEvaluatedAt: at },
      filings: [],
      newInformation: [],
      escalation: { perClock: [] },
    };

    await store.writeRecord(record);
    // Label so Jira dashboards and JQL can find complaints without the app.
    await jira.addLabel(issueKey, 'cc-complaint').catch(() => undefined);
    await store.appendAudit(issueKey, {
      at,
      actor,
      action: 'RECORD_CREATED',
      detail: { jurisdictions: intake.jurisdictions, claimedDate },
    });
    return ok({ record });
  });

export const getAwarenessCandidates = async (
  payload: unknown,
): Promise<ApiResult<{ candidates: ReturnType<typeof extractAwarenessCandidates>; claimedDate: string; effectiveDate: string }>> =>
  guard(async () => {
    const loaded = await loadRecord(asText(asRecord(payload).issueKey));
    if (!loaded.ok) return loaded;
    const record = loaded.data;
    const candidates = extractAwarenessCandidates(await sourcesFor(record.issueKey), record.createdAt);
    if (candidates.length > 0) {
      record.evidence = candidates;
      await store.writeRecord(record);
    }
    return ok({ candidates, claimedDate: record.awareness.claimedDate, effectiveDate: record.awareness.effectiveDate });
  });

export const setAwareness = async (payload: unknown, context?: CallerContext): RecordResult =>
  guard(async () => {
    const input = asRecord(payload);
    const loaded = await loadRecord(asText(input.issueKey));
    if (!loaded.ok) return loaded;
    const record = loaded.data;

    const date = asText(input.date);
    if (!isIsoDate(date)) return fail('DATE_INVALID', 'The awareness date must be a calendar date.');
    const reason = asText(input.reason).trim();
    const sourceRef = asText(input.sourceRef, 'panel');

    const candidates = extractAwarenessCandidates(await sourcesFor(record.issueKey), record.createdAt);
    const earliest = candidates[0]?.date;
    if (earliest && date > earliest && !reason) {
      return fail('REASON_REQUIRED', `The earliest evidence in the issue is ${earliest}. Record why ${date} is the date to use.`);
    }

    const at = nowIso();
    const actor = actorOf(context);
    record.awareness = {
      ...record.awareness,
      effectiveDate: date,
      reason: reason || 'Matches the earliest evidence in the issue.',
      sourceRef,
      setBy: actor,
      setAt: at,
    };
    recomputeClocks(record, at);

    await store.writeRecord(record);
    await store.appendAudit(record.issueKey, {
      at,
      actor,
      action: 'AWARENESS_SET',
      detail: { date, reason: record.awareness.reason, sourceRef, clocks: record.clocks.map((clock) => clock.id) },
    });
    return ok({ record });
  });

export const getFactSuggestions = async (
  payload: unknown,
): Promise<ApiResult<{ suggestions: ReturnType<typeof suggestFacts>; confirmed: ConfirmedFact[] }>> =>
  guard(async () => {
    const loaded = await loadRecord(asText(asRecord(payload).issueKey));
    if (!loaded.ok) return loaded;
    const record = loaded.data;
    const sources = await sourcesFor(record.issueKey);
    const suggestions = validateSuggestions(suggestFacts(sources), sources);
    record.suggestions = suggestions;
    await store.writeRecord(record);
    return ok({ suggestions, confirmed: record.facts });
  });

export const confirmFacts = async (payload: unknown, context?: CallerContext): RecordResult =>
  guard(async () => {
    const input = asRecord(payload);
    const loaded = await loadRecord(asText(input.issueKey));
    if (!loaded.ok) return loaded;
    const record = loaded.data;

    const submitted = Array.isArray(input.facts) ? input.facts.map(asRecord) : [];
    if (submitted.length === 0) return fail('INVALID_INPUT', 'Confirm at least one fact.');

    const sources = await sourcesFor(record.issueKey);
    const at = nowIso();
    const actor = actorOf(context);
    const accepted: ConfirmedFact[] = [];

    for (const entry of submitted) {
      const fact = asText(entry.fact) as FactKey;
      if (!validFactValue(fact, entry.value)) return fail('INVALID_INPUT', `The value for ${fact} is not valid.`);

      // The backend never trusts the client's quote: it must still appear in the issue.
      const sourceRef = asText(entry.sourceRef, 'description');
      const text = sources.find((source) => source.ref === sourceRef)?.text;
      if (text === undefined) return fail('QUOTE_NOT_FOUND', `The source ${sourceRef} is not part of this issue.`);
      if (!quoteFound(asText(entry.quote), text)) {
        return fail('QUOTE_NOT_FOUND', `The quote for ${fact} does not appear in ${sourceRef}. Confirm from the issue text.`);
      }

      accepted.push({
        fact,
        value: entry.value as FactValue,
        quote: asText(entry.quote),
        sourceRef,
        confirmedBy: actor,
        confirmedAt: at,
      });
    }

    const replaced = new Set(accepted.map((entry) => entry.fact));
    record.facts = [...record.facts.filter((entry) => !replaced.has(entry.fact)), ...accepted].sort((a, b) =>
      a.fact.localeCompare(b.fact),
    );

    await store.writeRecord(record);
    await store.appendAudit(record.issueKey, {
      at,
      actor,
      action: 'FACTS_CONFIRMED',
      detail: { facts: accepted.map((entry) => `${entry.fact}=${String(entry.value)}`) },
    });
    return ok({ record });
  });

export const runDetermination = async (
  payload: unknown,
  context?: CallerContext,
): Promise<ApiResult<{ determination: ComplaintRecord['determination'] }>> =>
  guard(async () => {
    const loaded = await loadRecord(asText(asRecord(payload).issueKey));
    if (!loaded.ok) return loaded;
    const record = loaded.data;

    const missing = missingRequiredFacts(record.facts);
    if (missing.length > 0) {
      return fail('FACTS_INCOMPLETE', `Confirm ${missing.join(' and ')} before running the determination.`);
    }

    const at = nowIso();
    const actor = actorOf(context);
    const decision = decide(record);
    applyDecision(record, decision, at, actor);
    record.readiness.lastEvaluatedAt = at;

    await store.writeRecord(record);
    await store.appendAudit(record.issueKey, {
      at,
      actor,
      action: 'DETERMINATION_RUN',
      detail: { outcome: decision.outcome, clocks: record.clocks.map((clock) => clock.id) },
    });
    return ok({ determination: record.determination });
  });

export const markFiled = async (payload: unknown, context?: CallerContext): RecordResult =>
  guard(async () => {
    const input = asRecord(payload);
    const loaded = await loadRecord(asText(input.issueKey));
    if (!loaded.ok) return loaded;
    const record = loaded.data;

    const clockId = asText(input.clockId);
    const clock = record.clocks.find((entry) => entry.id === clockId);
    if (!clock) return fail('CLOCK_NOT_FOUND', `This record has no clock ${clockId}.`);

    const filedAt = dateOr(input.filedAt, todayIso());
    if (clock.filedAt === filedAt) return ok({ record });

    const at = nowIso();
    const actor = actorOf(context);
    const reference = asText(input.reference);
    clock.filedAt = filedAt;
    clock.filingReference = reference;
    if (!record.filings.some((filing) => filing.clockId === clockId && filing.filedAt === filedAt)) {
      record.filings.push({ clockId, filedAt, reference, by: actor });
    }

    await store.writeRecord(record);
    await store.appendAudit(record.issueKey, {
      at,
      actor,
      action: 'CLOCK_FILED',
      detail: { clockId, filedAt, reference },
    });
    return ok({ record });
  });

export const recordNewInfo = async (payload: unknown, context?: CallerContext): RecordResult =>
  guard(async () => {
    const input = asRecord(payload);
    const loaded = await loadRecord(asText(input.issueKey));
    if (!loaded.ok) return loaded;
    const record = loaded.data;

    const date = asText(input.date);
    const note = asText(input.note).trim();
    if (!isIsoDate(date)) return fail('DATE_INVALID', 'The new-information date must be a calendar date.');
    if (!note) return fail('INVALID_INPUT', 'Describe what changed.');

    const at = nowIso();
    const actor = actorOf(context);
    record.newInformation.push({ id: `ni-${record.newInformation.length + 1}`, date, note, by: actor, at });
    recomputeClocks(record, at);

    await store.writeRecord(record);
    await store.appendAudit(record.issueKey, { at, actor, action: 'NEW_INFO', detail: { date, note } });
    return ok({ record });
  });

export const updateReadiness = async (payload: unknown, context?: CallerContext): RecordResult =>
  guard(async () => {
    const input = asRecord(payload);
    const loaded = await loadRecord(asText(input.issueKey));
    if (!loaded.ok) return loaded;
    const record = loaded.data;

    const items = Array.isArray(input.items) ? input.items.map(asRecord) : [];
    const changes: string[] = [];
    for (const entry of items) {
      const id = asText(entry.id);
      const item = record.readiness.items.find((candidate) => candidate.id === id);
      if (!item) return fail('INVALID_INPUT', `This record has no readiness item ${id}.`);
      if (typeof entry.done !== 'boolean') return fail('INVALID_INPUT', `The state for ${id} must be done or open.`);
      item.done = entry.done;
      changes.push(`${id}=${entry.done ? 'done' : 'open'}`);
    }

    const etaGiven = 'investigationEta' in input;
    const eta = asText(input.investigationEta).trim();
    if (eta && !isIsoDate(eta)) return fail('DATE_INVALID', 'The investigation ETA must be a calendar date.');
    if (etaGiven) {
      if (eta) record.readiness.investigationEta = eta;
      else delete record.readiness.investigationEta;
    }
    if (!etaGiven && changes.length === 0) return fail('INVALID_INPUT', 'Nothing to update.');

    const at = nowIso();
    const actor = actorOf(context);
    record.readiness.lastEvaluatedAt = at;
    await store.writeRecord(record);
    await store.appendAudit(record.issueKey, {
      at,
      actor,
      action: 'READINESS_UPDATED',
      detail: { items: changes, ...(etaGiven ? { investigationEta: eta || null } : {}) },
    });
    return ok({ record });
  });
