# TRACE

Requirement to code to test to manual check.
`M` = must ship, `S` = should ship, `C` = cut first.
The SPEC is `docs/SPEC.md`. Update this table at the end of every milestone.

| Req | Pri | Milestone | Code | Tests | Manual check | Status |
|---|---|---|---|---|---|---|
| REQ-001 | M | M4, M5 | `src/services.ts` (`startComplaint`), `src/ui/intake.tsx` | `tests/services/complaint.test.ts` | Start a record, see provisional clock | Done |
| REQ-002 | M | M4, M5 | `src/forge/store.ts`, `src/ui/panel.tsx` | `tests/services/complaint.test.ts` | Reload the panel, same record | Done |
| REQ-003 | M | M4, M5 | `src/services.ts` (`setAwareness`), `src/ui/awarenessTab.tsx` | `tests/services/complaint.test.ts` (REASON_REQUIRED) | Later date with no reason is refused | Done |
| REQ-004 | M | M3, M5, M9 | `src/engine/awareness.ts`, `src/ui/awarenessTab.tsx`, `src/services.ts` (`previewAwareness`) | A-01..A-03, preview suite | D-08 awareness story, preview tightens the clock | Done |
| REQ-005 | M | M4, M5 | `src/engine/facts.ts`, `src/services.ts` (`confirmFacts`), `src/ui/factsTab.tsx` | `tests/engine/facts.test.ts`, `tests/services/complaint.test.ts` | Quote that is not in the issue is refused | Done |
| REQ-006 | M | M1, M3, M5 | `src/engine/decision.ts`, `src/engine/packs/*`, `src/ui/factsTab.tsx` | T-01..T-04 | Expandable rule trace | Done |
| REQ-007 | M | M1, M4, M5 | `src/engine/clocks.ts`, `src/services.ts`, `src/ui/clocksTab.tsx` | G-01..G-12, U-01, U-02 | Provisional then confirmed clocks | Done |
| REQ-008 | M | M3, M5 | `src/engine/readiness.ts`, `src/ui/readinessTab.tsx` | readiness suite | D-12 shows gaps | Done |
| REQ-009 | M | M3, M5 | `src/engine/readiness.ts`, `src/services.ts` (`updateReadiness`) | readiness advisory suite | Investigation-ETA advisory | Done |
| REQ-010 | M | M2, M4, M5, M6 | `src/ui/board.tsx`, `src/services.ts` (`getBoard`) | `tests/fixtures/demo.test.ts`, `tests/services/complaint.test.ts` | Board tiles and urgency order | Done |
| REQ-011 | M | M2, M4, M6 | `src/engine/cluster.ts`, `src/services.ts` (`clusterSizeOf`), `src/ui/board.tsx` | C-01 | Cluster badges and the board banner | Done |
| REQ-012 | M | M6 | `src/engine/escalation.ts` (`planEscalations`, `markEscalated`), `src/services.ts` (`runEscalationNow`), `src/index.ts` (`scheduledEscalation`), `src/ui/board.tsx` | E-01, `tests/engine/escalation-plan.test.ts`, escalation suite in `tests/services/complaint.test.ts` | Label and comment appear, second run is a no-op | Done |
| REQ-013 | M | M3, M4, M5 | `src/engine/audit.ts`, `src/forge/store.ts`, `src/ui/recordTab.tsx` | H-01, `tests/services/complaint.test.ts` | Verify badge and tamper report | Done |
| REQ-014 | S | M4, M5, M7 | `src/engine/markdown.ts`, `src/services.ts` (`exportRecord`, `postRecordComment`), `src/ui/recordTab.tsx` | `tests/engine/view-markdown.test.ts`, comment suite in `tests/services/complaint.test.ts` | Copy Markdown, post once per record state | Done |
| REQ-015 | M | M7 | `src/services.ts` (`rovo*`), `src/index.ts` (action handlers), `manifest.yml` (`rovo:agent`, 4 `action`) | Rovo suite in `tests/services/complaint.test.ts` | Ask the agent the four starters | Done |
| REQ-016 | M | M2, M5 | `src/fixtures/demo.ts`, `src/ui/panel.tsx`, `src/ui/asOf.tsx` | `tests/fixtures/demo.test.ts` | Demo banner and time travel | Done |
| REQ-017 | M | M2, M5, M9 | `src/ui/panel.tsx`, `src/ui/urgency.tsx`, `src/ui/safety.tsx` | `tests/ui/format.test.ts` | Tabs, text urgency labels, safety footer | Done, polish at M9 |

## M3 - engine part 2: decision, awareness, readiness, audit

`src/engine/{decision,awareness,readiness,audit}.ts`.
`npm test`: 82 tests, 10 files, all passing. `npm run typecheck` and `forge lint` clean.

| Req | Code | Tests | Status |
|---|---|---|---|
| REQ-006 determination and rule trace | `src/engine/decision.ts` (`evaluateDecision`, `evaluatePredicate`) | `tests/engine/decision.test.ts` (T-01..T-04) | Done |
| REQ-004 awareness candidates | `src/engine/awareness.ts` (`extractAwarenessCandidates`) | `tests/engine/awareness.test.ts` (A-01..A-03) | Done |
| REQ-008 readiness gaps | `src/engine/readiness.ts` (`evaluateReadiness`) | `tests/engine/audit-readiness.test.ts` | Done |
| REQ-009 critical-path advisory | `src/engine/readiness.ts` (`evaluateReadiness` options) | `tests/engine/audit-readiness.test.ts` | Done |
| REQ-013 hash-chained audit | `src/engine/audit.ts` (`appendAuditEvent`, `verifyAuditChain`, `canonicalJson`) | `tests/engine/audit-readiness.test.ts` (H-01) | Done |

### M3 notes

- `Rule` gained `category` (`report`, `supplemental`, `correction_removal`). Only the earliest due date inside each `(jurisdiction, category)` pair becomes a live clock, so the 2-day EU threat clock replaces the 15-day clock instead of running beside it, and the trace still records the rule that lost. SPEC §4.6 was updated to match.
- SPEC gained §4.7 (filing readiness) and §4.8 (audit log). The requirements existed, the rules did not.
- The demo fixtures now derive every clock and every trace from `evaluateDecision` instead of hand-building them, so the demo data cannot drift from the engine.
- `audit.ts` uses `node:crypto` for SHA-256. That is a Node built-in, not a Forge import, and the engine still has no ambient I/O.

## M2 - UI shell, fixtures, cluster detector

`src/fixtures/demo.ts`, `src/engine/cluster.ts`, `src/ui/{urgency.tsx,demoData.ts,panel.tsx,board.tsx}`.
`npm test`: 56 tests, 7 files, all passing. `npm run typecheck` and `forge lint` clean. Deployed as version 2.1.0.

| Req | Code | Tests | Status |
|---|---|---|---|
| REQ-016 demo dataset | `src/fixtures/demo.ts` (`demoRecords(asOf)`, `demoIssueKeys()`) | `tests/fixtures/demo.test.ts` (12 rows, remaining days, urgency, tile counts) | Data done, UI wiring at M5 |
| REQ-010 board page | `src/ui/board.tsx` (tiles, urgency-sorted `DynamicTable`, cluster badges, empty/loading/error states) | `tests/fixtures/demo.test.ts` tile counts | UI done on fixtures, backend at M6 |
| REQ-011 cluster detector | `src/engine/cluster.ts` (`findClusters`, `clusterSizes`) | `tests/engine/cluster.test.ts` (C-01) | Done |
| REQ-017 panel layout | `src/ui/panel.tsx` (tabs Clocks, Facts, Awareness, Readiness, Record) | - | UI done on fixtures |
| Urgency labels | `src/ui/urgency.tsx` (`UrgencyLozenge`, `boardRowFor`, `compareForBoard`) | `tests/engine/urgency.test.ts` | Done |

### M2 notes

- U-02 was tightened: `worstUrgency` now returns `filed` when confirmed clocks exist but all are filed, and `undetermined` only when no confirmed clock exists. `BoardUrgency` gained `filed`.
- `DynamicTable.head` in UI Kit 2 is `{ cells: [...] }`, not a bare array. `Lozenge` and `SectionMessage` children must be plain strings.
- The SPEC §9 table changed one cell: D-10's lot is now LOT-2026-0930. With the old lot, D-01, D-02 and D-10 all shared model and failure mode on two lots and the dataset produced an unintended InfuLine cluster.
- A second legitimate cluster is now documented in SPEC §9: D-03 and D-12 (GlucoRead GR-9, lot 0311, reading drift, 10 days apart).
- The UI reads a single demo data module (`src/ui/demoData.ts`, `DEMO_AS_OF = '2026-06-17'`). M5 replaces that module with resolver calls; nothing else in the UI imports fixture code directly.

## M1 - engine part 1: dates, holidays, clocks, packs

`src/engine/{types,dates,holidays,clocks,escalation}.ts`, `src/engine/packs/{usFda,euMdr,index}.ts`.
`npm test`: 41 tests, 5 files, all passing. `npm run typecheck` and `forge lint` clean.

| Req | Code | Tests | Status |
|---|---|---|---|
| REQ-007 date and clock logic | `src/engine/dates.ts`, `src/engine/clocks.ts` | `tests/engine/dates.test.ts`, `tests/engine/clocks.test.ts` (G-01..G-12) | Done |
| REQ-007 urgency | `src/engine/escalation.ts` | `tests/engine/urgency.test.ts` (U-01, U-02) | Done |
| REQ-006 rule packs (data) | `src/engine/packs/usFda.ts`, `src/engine/packs/euMdr.ts`, `src/engine/packs/index.ts` | `tests/engine/clocks.test.ts` rule pack suite | Done |
| REQ-006 predicate evaluation | deferred to `src/engine/decision.ts` | - | M3 |
| SPEC §4.2 holidays | `src/engine/holidays.ts` | `tests/engine/holidays.test.ts` | Done |

### M1 notes

- SPEC §4.4 gained two facts the rule packs need but the table was missing: `correction_or_removal_planned` (21 CFR 806.10) and `unanticipated_serious_deterioration` (EU Art. 87(5)). The SPEC was updated rather than bending the rules.
- `Rule.appliesWhen` is declarative predicate data. Evaluation lands in `src/engine/decision.ts` at M3 with T-01..T-04.
- `addWorkdays` needs holidays for the years a window spans, so `holidaysAround` builds year-1 to year+2 to cover the New Year 2028 observed on 2027-12-31 case.
- A test transcription error caught the Thanksgiving 2028 date: the 4th Thursday is 2028-11-23, not 2028-11-25.

## M0 - project setup

| Item | Evidence | Status |
|---|---|---|
| Forge app registered | `app.id` = `ari:cloud:ecosystem::app/afd1230e-d4d3-4074-9877-cc6562468429` in `manifest.yml` | Done |
| Manifest declares SPEC §7.1 modules | `tests/manifest.test.ts`, 5 tests pass | Done |
| Manifest scopes match SPEC §7.3 | `tests/manifest.test.ts` scope test | Done |
| Rovo actions GET-only | `tests/manifest.test.ts` | Done |
| TypeScript strict, Vitest, folders | `tsconfig.json`, `package.json`, `src/{engine,forge,ui,fixtures}`, `tests/` | Done |
| `forge lint` clean | `No issues found.` | Done |
| Deploy to development | version 2.0.0 | Done |
| Install on a Jira site | a development Jira site | Done |
| Panel renders "Complaint Clock" and the safety footer | Not yet verified in a browser: the site session is logged out | Open |

### M0 notes

- `tsconfig.json` must not set `noEmit`, because Forge's automatic packaging compiles the app with `ts-loader` and fails with "TypeScript emitted no output". `npm run typecheck` passes `--noEmit` on the command line instead.
- Forge rejects `timeoutSeconds` on functions consumed by an `action` module: only consumer modules and `scheduledTrigger` accept a custom timeout.
- Each UI Kit entry file must call `ForgeReconciler.render` itself. Shared components live in `src/ui/safety.tsx` so importing them never pulls a second `render` call into another bundle.

## M4 - persistence, resolvers and Jira integration

`src/forge/store.ts`, `src/forge/jira.ts`, `src/services.ts`, `src/index.ts`, plus `src/engine/{text,facts,view,markdown}.ts`.
`npm test`: 131 tests, 13 files, all passing. `npm run typecheck` and `forge lint` clean.

| Req | Code | Tests | Status |
|---|---|---|---|
| REQ-001 start a record | `services.startComplaint`, `provisionalClocks` | `tests/services/complaint.test.ts` | Done |
| REQ-002 persist and retrieve | `store.readRecord`, `store.writeRecord` | `tests/services/complaint.test.ts` | Done |
| REQ-003 awareness with a reason | `services.setAwareness` | `REASON_REQUIRED` and accepted-reason cases | Done |
| REQ-005 evidence-linked facts | `engine/facts.ts`, `services.confirmFacts` | `tests/engine/facts.test.ts`, `QUOTE_NOT_FOUND` cases | Done |
| REQ-007 clocks from awareness | `services.recomputeClocks`, `withFilings` | filing-idempotency and recompute cases | Done |
| REQ-008, REQ-009 readiness | `engine/readiness.ts` `baseReadiness`, `getReadiness` | readiness suite | Done |
| REQ-010 board read model | `services.getBoard`, `engine/view.ts` | demo fallback, live records, tiles | Done |
| REQ-013 audit chain in storage | `store.appendAudit` (pages of 50), `services.verifyAudit` | full-workflow verify, tamper reporting | Done |
| REQ-014 Markdown record | `engine/markdown.ts`, `services.exportRecord` | `tests/engine/view-markdown.test.ts` | Markdown done |

### M4 notes

- Reads go through `api.asUser()` so Jira applies the reader's permissions. Writes (labels, comments) go through `api.asApp()` so the hourly escalation runs with no user in context.
- The audit log is paged (`audit:<issueKey>:<n>`, 50 events per page) because one KVS value caps at 240 KiB.
- The board uses one `kvs.query` prefix scan, not JQL. The label is still applied for Jira-side dashboards. `kvs.query` is eventually consistent, so a brand new record can lag by a moment.
- `startComplaint` is idempotent, and the claimed awareness date defaults to the issue creation date after slicing the ISO datetime to a date.
- `service` tests mock only `src/forge/store` and `src/forge/jira`, so they run the real service code and the real audit chain.

## M5 - wire the UI to the backend

`src/ui/{api,format,feedback,asOf,tabProps,clocksTab,factsTab,awarenessTab,readinessTab,recordTab,intake}.tsx`, rewritten `src/ui/{panel,board,urgency}.tsx` and `src/ui/demoData.ts`, plus `services.updateReadiness`.
`npm test`: 142 tests, 14 files, all passing. `npm run typecheck` and `forge lint` clean.

| Req | Code | Tests | Status |
|---|---|---|---|
| REQ-001 start a record from the panel | `src/ui/intake.tsx` | `tests/services/complaint.test.ts` | Done |
| REQ-002 panel reads the stored record | `src/ui/panel.tsx` (`getComplaint`) | `tests/services/complaint.test.ts` | Done |
| REQ-003 awareness with a required reason | `src/ui/awarenessTab.tsx` | `REASON_REQUIRED` case | Done |
| REQ-004 Awareness Archaeologist UI | `src/ui/awarenessTab.tsx` (candidates, quote, source ref, Use this date) | A-01..A-03 | Done |
| REQ-005 suggestion chips and Confirm | `src/ui/factsTab.tsx` | `tests/engine/facts.test.ts` | Done |
| REQ-006 determination and rule trace | `src/ui/factsTab.tsx` (`Show rule trace`) | T-01..T-04 | Done |
| REQ-007 clocks, urgency and progress | `src/ui/clocksTab.tsx`, `src/ui/urgency.tsx` | G-01..G-12, U-01, U-02 | Done |
| REQ-008 readiness checklist | `src/ui/readinessTab.tsx`, `services.updateReadiness` | readiness suite, 3 new service tests | Done |
| REQ-009 investigation-ETA advisory | `src/ui/readinessTab.tsx` (Options to consider) | ETA-after-deadline test | Done |
| REQ-010 board on live data | `src/ui/board.tsx` (`getBoard`) | demo fallback and live board tests | Done |
| REQ-013 audit tab with Verify | `src/ui/recordTab.tsx` | chain verify and tamper tests | Done |
| REQ-014 record as Markdown | `src/ui/recordTab.tsx` (`exportRecord`) | `tests/engine/view-markdown.test.ts` | Done |
| REQ-016 demo fallback and time travel | `src/ui/asOf.tsx`, `src/ui/panel.tsx` | `tests/fixtures/demo.test.ts` | Done |
| REQ-017 text urgency labels and safety footer | `src/ui/urgency.tsx`, `src/ui/safety.tsx` | `tests/ui/format.test.ts` | Done |

### M5 notes

- `src/ui/api.ts` is the only place that imports `@forge/bridge`. Every tab calls one operation and renders the `{ ok, data | error }` envelope, so an error never blanks the panel.
- The panel falls back to the CC-108 fixture when `getComplaint` returns `NOT_FOUND`, and shows the demo banner and the intake form in that state. Nothing is written to the site in demo mode.
- Time travel is display only: `asOf` is passed to `getComplaint`, `getBoard` and `exportRecord`. No scheduled job runs from the control.
- `boardRowFor`, `compareForBoard` and `BoardRow` were deleted. The board renders the already sorted `ComplaintView[]` from `getBoard`, so the sort order has one implementation, in the engine.
- `updateReadiness` was added because the checklist needs a write path before M6. It audits `READINESS_UPDATED` like every other mutation.

## M6 - escalation job, labels, cluster badge on the board

`src/engine/escalation.ts` (`ESCALATION_LABELS`, `planEscalations`, `markEscalated`, `escalationComment`), `src/services.ts` (`runEscalationNow`, `cc-complaint` label at start), `src/forge/jira.ts` (`removeLabel`), `src/index.ts` (`scheduledEscalation`), `src/ui/board.tsx` (Run escalation now).
`npm test`: 153 tests, 15 files, all passing. `npm run typecheck` and `forge lint` clean.

| Req | Code | Tests | Status |
|---|---|---|---|
| REQ-012 hourly escalation | `scheduledEscalation` -> `services.runEscalationNow` | `tests/engine/escalation-plan.test.ts`, escalation suite in `tests/services/complaint.test.ts` | Done |
| REQ-012 idempotency (E-01) | `planEscalations` compares against `record.escalation.perClock` | E-01: second run at the same date sends nothing; audit holds one `ESCALATION_SENT` | Done |
| REQ-011 cluster badge | `board.tsx` column "Repeat failures" | `C-01` | Done |
| REQ-010 board | `getBoard` prefix scan plus `sortViews` | live board test | Done |

### M6 notes

- Planning is pure: `planEscalations(records, asOf)` returns comments and labels, and `markEscalated` records the level. The service posts and writes, so a duplicate scheduled invocation cannot double-post.
- A promotion removes the previous label with `PUT .../issue/{key}` and `update.labels: [{ remove }]`, which the Jira API documents alongside `add`.
- Escalation only ever moves up. A clock that improves (say, a later awareness date) is not re-commented, which avoids churn in the issue.
- The job posts at most 20 escalations per run and reports the rest as deferred, so the 25 s user-invoked budget holds.
- The board's Run escalation now button is disabled in demo mode: the demo records are not issues on the site, so there is nothing to label.

## M7 - Rovo agent actions and the record comment

`src/services.ts` (`rovoGetComplaintClock`, `rovoListClocksAtRisk`, `rovoGetBlockingGaps`, `rovoGetComplaintRecord`, `postRecordComment`), `src/index.ts` (four action handlers), `src/ui/recordTab.tsx` (Post record as a comment).
`npm test`: 160 tests, 15 files, all passing. `npm run typecheck` and `forge lint` clean.

| Req | Code | Tests | Status |
|---|---|---|---|
| REQ-015 get-complaint-clock | `services.rovoGetComplaintClock` | demo answer, missing-record answer, live answer | Done |
| REQ-015 list-clocks-at-risk | `services.rovoListClocksAtRisk` | horizon filter, urgency filter | Done |
| REQ-015 get-blocking-gaps | `services.rovoGetBlockingGaps` | CC-112 gaps with reasons | Done |
| REQ-015 get-complaint-record | `services.rovoGetComplaintRecord` | facts with quotes, determination | Done |
| REQ-014 record comment | `services.postRecordComment` | posts once, re-posts after a change | Done |

### M7 notes

- The four actions are thin wrappers over the same services the panel calls, so the agent cannot disagree with the UI.
- Every action answers even when nothing exists: it returns `note` with the next step instead of an error, because a chat agent reads better than it handles failures.
- An action takes the issue key from the tool input or, if the conversation is about an issue, from `payload.context.jira.issueKey`.
- Action payloads are capped in size: the at-risk list stops at 15 rows and sets `truncated`.
- The record comment posts once per record state. It compares the audit `seq` of the last `RECORD_POSTED` against the last record-changing event, so a repeat click posts nothing and a later change earns a fresh comment.

## M9 - polish, demo preview, unused-code gate

`src/services.ts` (`previewAwareness`), `src/ui/panel.tsx` (preview banner), `src/ui/awarenessTab.tsx` (Preview this date), `tsconfig.json` (`noUnusedLocals`), plus dead-code removal.
`npm test`: 163 tests, 15 files, all passing. `npm run typecheck` and `forge lint` clean.

| Req | Code | Tests | Status |
|---|---|---|---|
| REQ-004 demo preview | `previewAwareness`, panel preview state | preview tightens CC-108 from critical to breached; refuses a real record; rejects a malformed date | Done |
| REQ-016 demo path with no setup | `docs/JUDGES.md` Path A and B | manual | Documented |
| Hygiene | `noUnusedLocals`, unused imports and constants removed | `tsc --noEmit --noUnusedLocals` clean | Done |

### M9 notes

- The demo panel could show the Archaeologist's evidence but not act on it, because the fixture is not an issue on the site. `previewAwareness` recalculates the example in memory, so the marquee demo moment works with zero setup and still writes nothing.
- `noUnusedLocals` is now on in `tsconfig.json`, and Forge's own packaging still builds.

## M11 - access rule, services split, MCP tools

`src/services/` (split from `src/services.ts`: `result`, `access`, `recordModel`, `complaint`, `readModels`, `board`, `escalation`, `rovo`), `src/forge/jira.ts` (`canBrowseIssue`, `browsableProjects`), `manifest.yml` (`rovo:mcp`, `app.rovo`), `skills/complaint-clock/SKILL.md`.
`npm test`: 178 tests, 16 files, all passing. `npm run typecheck` clean. `forge lint`: manifest valid, no issues.

| Req | Code | Tests | Status |
|---|---|---|---|
| SPEC §7.2 access rule, panel reads | `services/access.loadRecord` | hidden issue answers `NOT_FOUND` for getComplaint, getRecord, verifyAudit, exportRecord, getReadiness | Done |
| SPEC §7.2 access rule, panel writes | `services/access.loadRecord` | markFiled, updateReadiness, recordNewInfo, postRecordComment refused; audit and record unchanged | Done |
| SPEC §7.2 access rule, board | `services/board.portfolio` via `listVisibleRecords` | complaint in a hidden project left off the board and tiles | Done |
| REQ-015 access rule, Rovo | `services/rovo` via `readVisibleRecord` and `portfolio` | hidden live record not answered; hidden project not in at-risk list; synthetic data still answers | Done |
| Jira permission adapter | `forge/jira.canBrowseIssue`, `browsableProjects` | `tests/forge/jira-access.test.ts`: 200 yes/no, 401/403/404 deny, 503 reports unavailable, one call per project | Done |
| REQ-015 MCP tools | `manifest.yml` `rovo:mcp` `complaint-clock-mcp` | `tests/manifest.test.ts`: exactly the four GET actions, name and `app.rovo` limits | Done |

### M11 notes

- The bug: records live in app storage, and most resolvers took the issue key from the client without touching Jira, so anyone with the app could read or change the record of an issue they could not browse, and the board and the agent listed every complaint on the site. Reproduced first as five failing service tests, one per path.
- A hidden record answers exactly like a missing one, so the app cannot be used to discover which hidden issues are complaints.
- `startComplaint` now reads the issue as the caller before returning an existing record.
- The access check adds one Jira call per resolver and one per distinct project on the board. The scheduled job has no caller and is exempt.
- `services.ts` was 800 lines covering six concerns. It is now one module per concern behind `src/services/index.ts`, so `src/index.ts` and the UI imports did not change. `runDetermination` and `recomputeClocks` now share `decide` and `applyDecision` instead of two copies of the same block, and the escalation job no longer computes `markEscalated` twice per action.
- `rovo:mcp` re-exposes the existing actions and needs no new scope, so installed sites upgrade without re-consent (`forge lint` raised no approval rule). `app.rovo` is included now because the docs make it mandatory for `rovo:mcp` apps from 5 January 2027.
- Checked live on the development install after deploy: the board loads (getBoard through the access rule), the panel on an issue with no record falls back to the CC-108 example, and Preview this date moves CC-108 from 1 day left to 11 days overdue.
- Found live and fixed: the Repeat failures column showed "-" on every row. `clusterSizes` is keyed by issue key but the board looked it up by cluster key, so the badge never appeared. Pinned by a board test on the SPEC §9 clusters (CC-105/109/111 = 3, CC-103/112 = 2, InfuLine = 1). The panel's cluster size now uses the same 90-day rule instead of counting every record with the same key.
- Found live and fixed: the board and the panel repeated "Complaint Clock" under the title Jira already renders for the module.
- Not checked live: the Rovo agent, because Rovo is not enabled on the development site.- Found live on production and fixed: time travel did not move the demo clocks. The synthetic complaints were generated relative to the simulated date, so every remaining-days value stayed put and CC-104 never left watch. They are now dated from the real today in the board, the panel example, the preview and the Rovo answers, and `asOf` only moves the view. Pinned by two tests: CC-104 goes watch, warning, critical, breached at +0, +5, +10, +20, and Rovo agrees at +10. Checked live: at +10 days CC-104 reads "Due today, Critical".
- Production: deployed and installed on the development site in place of the development install. Board, demo fallback and time travel checked live on the production install.

## M12 - Rovo agent and live record checked on sites with a first-time install

`npm test`: 188 tests, 16 files, all passing. `npm run typecheck` and `forge lint` clean.

| Req | Code | Tests | Status |
|---|---|---|---|
| REQ-015 window and citation in every answer | `services/rovo.ts` (`windowOf`, `clockLine`, at-risk rows) | work day and calendar wording; every at-risk row cites its rule | Done |
| REQ-015, REQ-016 synthetic answers labelled | `services/rovo.ts` (`dataNote`) | present on demo answers, absent on live ones | Done |
| REQ-004 honest unscanned state | `src/ui/awarenessTab.tsx` | live | Done |
| REQ-017 people shown by name | `src/ui/actor.tsx`, `format.isAccountId` | both account id shapes; app labels stay text | Done |

### M12 notes

- First-time production install: the board loads with the demo dataset and no setup.
- Found live and fixed: the agent said the CC-108 deadline was counted in calendar days. 21 CFR 803.53 is 5 work days. The action never returned the day type, so the model guessed. Every clock now carries its window in words, and the prompt forbids inferring it.
- Checked live on production after the fix: the three questions in `docs/JUDGES.md` step 4 answer correctly, with citations, windows and the synthetic-data label.
- Checked live on a development install: starting a record on a real issue gives a provisional 5-work-day clock that skips Christmas Day and the weekend, and the scan finds the date in the issue summary with its quote.
- Checked live on the same record: the Rovo action runs the `asUser` permission check and answers, so the access rule works inside Rovo actions.
- Found live and fixed: the Awareness tab said "No earlier evidence found" before any scan had run, and showed raw account ids.
- Not checked live: a second user without browse permission. That case is covered by the service tests only.
- Judges' install link generated for production (sharing with anyone, Jira only) and used end to end on a site with no other install of the app.
- Full live path rehearsed on production on a real issue: start, suggest and confirm facts, determination with trace, scan, awareness change (30 days left to 5 days overdue), escalation comment and `cc-breached` label, a second escalation run that posts nothing, and audit verification.
- Found in rehearsal and fixed: outcomes showed as `serious_injury`, and escalation comments said "1 days overdue". Both are live.
- Awareness nuance recorded in SPEC section 3, README and JUDGES: 21 CFR 803.3 defines awareness more narrowly for 5-work-day remedial-action reports than for 30-day reports.
- Found by the owner on the live board and fixed: the "Showing" date sat 6px below its buttons. UI Kit adds a 12px top margin to a paragraph that is not first in its row. Text that follows something in a row is now a span (`InlineHint` in `src/ui/feedback.tsx`). Measured live: all items in the row share one centre line.
- Found before recording and fixed: the rule trace showed code names such as `remedial_action_required` and rule ids, with a doubled full stop. Reasons are now full sentences and rules are named by their label. Pinned by a test over every trace line.
- Found by reading the rule trace against EUR-Lex and fixed: all three EU MDR citations named the wrong paragraph. Regulation (EU) 2017/745 sets 15 days in Article 87(3), 2 days in 87(4) and 10 days in 87(5). The deadlines themselves were right. SPEC section 4.6 carried the same mistake and was corrected. Records whose determination ran before this fix keep the old text until it is run again.
