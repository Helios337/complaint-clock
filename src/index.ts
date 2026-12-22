import Resolver from '@forge/resolver';
import * as services from './services';

/**
 * Backend entry point for every module in manifest.yml.
 * Resolver names are the contract in docs/SPEC.md §7.2; each one validates input and
 * delegates to services.ts.
 */
const resolver = new Resolver();

const operations: Record<string, (payload: unknown, context?: services.CallerContext) => Promise<unknown>> = {
  startComplaint: services.startComplaint,
  getComplaint: services.getComplaint,
  setAwareness: services.setAwareness,
  getAwarenessCandidates: services.getAwarenessCandidates,
  getFactSuggestions: services.getFactSuggestions,
  confirmFacts: services.confirmFacts,
  runDetermination: services.runDetermination,
  markFiled: services.markFiled,
  recordNewInfo: services.recordNewInfo,
  getReadiness: services.getReadiness,
  updateReadiness: services.updateReadiness,
  getRecord: services.getRecord,
  verifyAudit: services.verifyAudit,
  exportRecord: services.exportRecord,
  getBoard: services.getBoard,
  runEscalationNow: services.runEscalationNow,
  postRecordComment: services.postRecordComment,
  previewAwareness: services.previewAwareness,
};

for (const [name, operation] of Object.entries(operations)) {
  resolver.define(name, async ({ payload, context }) =>
    operation(payload, { accountId: (context as services.CallerContext | undefined)?.accountId }),
  );
}

export const handler = resolver.getDefinitions();

/**
 * Hourly trigger: recompute urgency, then comment and label once per level change.
 * The plan is idempotent, so a duplicate invocation cannot double-post (REQ-012).
 * Errors are logged and swallowed because Forge does not retry a failed trigger.
 */
export const scheduledEscalation = async (): Promise<void> => {
  const result = await services.runEscalationNow({});
  if (!result.ok) {
    console.error(`Complaint Clock escalation failed: ${result.error.code} ${result.error.message}`);
    return;
  }
  const { sent, failed, deferred } = result.data;
  console.log(`Complaint Clock escalation: ${sent.length} sent, ${failed.length} failed, ${deferred} deferred.`);
};

/**
 * Rovo actions (REQ-015). Each one is GET-only and answers from the same services the
 * panel uses, so the agent and the panel can never disagree. Inputs arrive flat, with the
 * conversation context under `payload.context`.
 */
type ActionPayload = { context?: { jira?: { issueKey?: string } } };

export const rovoGetComplaintClock = async (payload: ActionPayload): Promise<unknown> =>
  services.rovoGetComplaintClock({ issueKey: payload?.context?.jira?.issueKey, ...payload });

export const rovoListClocksAtRisk = async (payload: ActionPayload): Promise<unknown> =>
  services.rovoListClocksAtRisk(payload);

export const rovoGetBlockingGaps = async (payload: ActionPayload): Promise<unknown> =>
  services.rovoGetBlockingGaps({ issueKey: payload?.context?.jira?.issueKey, ...payload });

export const rovoGetComplaintRecord = async (payload: ActionPayload): Promise<unknown> =>
  services.rovoGetComplaintRecord({ issueKey: payload?.context?.jira?.issueKey, ...payload });
