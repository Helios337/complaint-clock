# IDEAS - parked, not in scope

## Scope freeze (set at M0, do not reopen)

Frozen scope is `docs/SPEC.md` section 12. Every `M` requirement ships. `S` requirements ship if the T0+16 h checkpoint is met. `C` requirements are cut first.

Frozen modules: `jira:issuePanel`, `jira:globalPage`, `function`, `scheduledTrigger`, `action` (GET only), `rovo:agent`, `rovo:mcp` (added after the freeze: it re-exposes the four existing GET actions and needs no new scope).

Frozen scopes: `read:jira-work`, `write:jira-work`, `storage:app`.

Anything below this line is parked until after submission. Adding it now is a scope violation, not a good idea.

## Parked

- **Confluence macro** that renders the same clocks on a quality page.
- **Teamwork Graph connector** linking complaints to risk files and CAPA.
- **Bitbucket integration** tying a firmware fix commit to the complaint that triggered it.
- **JSM portal intake** so a field engineer can file a complaint without a Jira licence.
- **EUDAMED export** in the EU MIR format.
- **eMDR export** in the FDA ESG XML shape.
- **Custom UI board** with a Gantt of clocks. UI Kit is enough for the demo.
- **Multi-tenant settings page** for editing rule packs at runtime. Rule packs are code-defined for now.
- **Email and Teams notifications** on escalation.
- **LLM summarisation of the whole complaint** for the record tab.
- **Role-based approval chains** (QA signs, RA signs).
- **Slack bot** mirror of the Rovo agent.
- **Historical analytics** on how often provisional clocks were superseded.
- **Per-site holiday calendars** for non-US jurisdictions.
- **Confidence scoring on awareness candidates** beyond ambiguous and unambiguous.

## Rejected on purpose

- **Auto-setting the awareness date when confidence is high.** The whole product promise is that a human confirms the date. Automation here would undermine the audit story.
- **LLM deciding reportability.** The rule engine decides, with a trace. The LLM only extracts and quotes.
- **Claiming Part 11 compliance.** Jira Cloud is not natively Part 11 compliant. Claiming it would be false.
- **Hardcoded demo path presented as live.** Demo mode is labelled on screen.
