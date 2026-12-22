/**
 * Shared engine types. Pure data, no Forge imports, no ambient I/O.
 * Mirrors docs/SPEC.md §4.3, §4.4, §4.6 and §5.
 */

export type Jurisdiction = 'US' | 'EU';
export type DayType = 'calendar' | 'workday';
export type ClockState = 'provisional' | 'confirmed';
export type Urgency = 'on-track' | 'watch' | 'warning' | 'critical' | 'breached';
export type BoardUrgency = Urgency | 'undetermined' | 'filed';
export type Outcome = 'death' | 'serious_injury' | 'malfunction' | 'no_harm';

/**
 * Confirmed facts only. A missing key means the fact is unknown, and the decision
 * engine must treat an unknown fact as absent and say so in the trace.
 */
export interface Facts {
  outcome?: Outcome;
  serious_public_health_threat?: boolean;
  remedial_action_required?: boolean;
  correction_or_removal_planned?: boolean;
  unanticipated_serious_deterioration?: boolean;
  device_malfunction?: boolean;
  product?: string;
  model?: string;
  lot?: string;
  failure_mode?: string;
  implanted?: boolean;
}

export type FactKey = keyof Facts;
export type FactValue = string | boolean;

/** A rule condition is declarative data, so the rule packs stay reviewable. */
export type Predicate =
  | { kind: 'always' }
  | { kind: 'fact'; fact: FactKey; equals: FactValue }
  | { kind: 'fact-in'; fact: FactKey; values: FactValue[] }
  | { kind: 'all'; of: Predicate[] }
  | { kind: 'any'; of: Predicate[] };

export interface Rule {
  id: string;
  jurisdiction: Jurisdiction;
  label: string;
  citation: string;
  days: number;
  dayType: DayType;
  appliesWhen: Predicate;
  /** `conservative` marks the rule used for provisional clocks at intake. */
  authority: 'conservative' | 'determined';
  /**
   * Which filing the clock belongs to. Within one category and jurisdiction the
   * rule with the earliest due date wins, so a threat rule outranks a longer one.
   */
  category: 'report' | 'supplemental' | 'correction_removal';
  /** A supplemental rule counts from the new-information date, not awareness. */
  basis?: 'new_information';
}

export interface Clock {
  id: string;
  jurisdiction: Jurisdiction;
  ruleId: string;
  ruleLabel: string;
  basisDate: string;
  dueDate: string;
  totalDays: number;
  state: ClockState;
  citation: string;
  filedAt?: string;
  filingReference?: string;
}

export interface TraceEntry {
  ruleId: string;
  jurisdiction: Jurisdiction;
  citation: string;
  applies: boolean;
  reason: string;
}

export type DeterminationOutcome = 'reportable' | 'not_reportable';

/** A date the engine proposed as earlier awareness evidence. A human accepts it. */
export interface AwarenessCandidate {
  date: string;
  quote: string;
  sourceRef: string;
  ambiguous: boolean;
  readings?: string[];
  recommended?: boolean;
}

export interface ConfirmedFact {
  fact: FactKey;
  value: FactValue;
  quote: string;
  sourceRef: string;
  confirmedBy: string;
  confirmedAt: string;
}

export interface FactSuggestion {
  fact: FactKey;
  value: FactValue;
  quote: string;
  sourceRef: string;
  confidence: number;
}

export interface ReadinessItem {
  id: string;
  label: string;
  required: boolean;
  done: boolean;
  evidenceRef?: string;
}

export interface Filing {
  clockId: string;
  filedAt: string;
  reference: string;
  by: string;
}

export interface NewInformationEvent {
  id: string;
  date: string;
  note: string;
  by: string;
  at: string;
}

/** One document per issue key in Forge KVS. See docs/SPEC.md §5. */
export interface ComplaintRecord {
  issueKey: string;
  createdAt: string;
  createdBy: string;
  demo: boolean;
  intake: {
    product: string;
    model: string;
    lot: string;
    reportedBy: string;
    countryOfIncident: string;
    jurisdictions: Jurisdiction[];
    summary: string;
    patientImpact: string;
  };
  awareness: {
    claimedDate: string;
    effectiveDate: string;
    reason: string;
    sourceRef: string;
    setBy: string;
    setAt: string;
  };
  evidence: AwarenessCandidate[];
  facts: ConfirmedFact[];
  suggestions: FactSuggestion[];
  determination: {
    ranAt: string;
    ranBy: string;
    outcome: DeterminationOutcome;
    reportable: boolean;
    clocks: Clock[];
    trace: TraceEntry[];
  };
  clocks: Clock[];
  readiness: { items: ReadinessItem[]; lastEvaluatedAt: string; investigationEta?: string };
  filings: Filing[];
  newInformation: NewInformationEvent[];
  escalation: { perClock: { clockId: string; lastLevel: string; lastRunAt: string }[] };
}
