/**
 * The operations behind every surface: panel resolvers, board, scheduled escalation and
 * Rovo actions. The engine computes; these modules check access, persist, read Jira and
 * write the audit trail.
 *
 * | Module          | Owns                                                        |
 * |-----------------|-------------------------------------------------------------|
 * | result.ts       | the `{ ok, data | error }` envelope and input helpers        |
 * | access.ts       | the Jira permission check on every stored record            |
 * | recordModel.ts  | text sources, provisional clocks, recomputing a decision    |
 * | complaint.ts    | the record lifecycle, one audit event per mutation          |
 * | readModels.ts   | panel reads, Markdown export and comment, demo preview      |
 * | board.ts        | the portfolio shared by the board and the at-risk list      |
 * | escalation.ts   | the hourly job                                              |
 * | rovo.ts         | the four GET actions and MCP tools                          |
 */

export type { ApiError, ApiResult, CallerContext } from './result';
export * from './complaint';
export * from './readModels';
export { getBoard } from './board';
export { runEscalationNow, type EscalationRun } from './escalation';
export * from './rovo';
