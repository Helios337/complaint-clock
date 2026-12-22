---
name: complaint-clock
description: Explain regulatory deadline exposure for medical-device complaints tracked in Jira with the Complaint Clock app. Use when asked what complaint reports are due, how long is left on a complaint's FDA or EU MDR clock, what is blocking a filing, or what a complaint record says. Read-only decision support; never decides reportability.
---

# Complaint Clock

Complaint Clock is an Atlassian Forge app that counts regulatory reporting deadlines for medical-device complaints from the day anyone became aware, not the day the complaint was logged.
This skill tells an agent how to use its four read-only MCP tools well.

Decision support - requires human review and approval.

## Connect

1. A site admin installs Complaint Clock on Jira Cloud and enables its tools under **Atlassian Administration -> Apps -> Sites -> your site -> Connected apps -> Complaint Clock**.
2. Add this remote MCP server to your client: `https://mcp.atlassian.com/forge/afd1230e-d4d3-4074-9877-cc6562468429`
3. Approve the OAuth consent screen and pick the site.

Every tool runs with the signed-in user's own Jira permissions: a complaint on an issue they cannot browse does not exist as far as the tools are concerned.
On a site with no complaint records yet, the tools answer from a labelled synthetic dataset (`demo: true`, issue keys `CC-101` to `CC-112`).

## Tools

| Tool | Use it when asked | Input |
|---|---|---|
| `list-clocks-at-risk` | What is due soon, what is late, what to look at first | `withinDays` (optional, default 7) |
| `get-complaint-clock` | How long is left on a named complaint | `issueKey`, for example `CC-108` |
| `get-blocking-gaps` | What stops a complaint being ready for Regulatory Affairs review | `issueKey` |
| `get-complaint-record` | What was confirmed: awareness date and source, facts with quotes, determination | `issueKey` |

Always call a tool before answering.
Never state a deadline the tools did not return.

## How to answer

- Cite the Jira issue key and the rule citation (for example `21 CFR 803.50` or `EU MDR Art. 87(3)`) for every deadline.
- State each clock's `window` as returned, for example "5 work days". Never infer whether days are calendar or work days.
- A clock with `state: provisional` comes from the most conservative intake rule. Say so, and say it may move after a person runs the determination.
- `remainingDays` below zero means the deadline has passed. Say "breached by N days".
- When a tool returns `note` instead of data, repeat the note: it names the next step, usually opening the Complaint Clock panel on the issue and choosing **Start complaint record**.
- When `demo` is `true`, say the answer comes from synthetic demo data.
- Use a short table when listing more than two complaints.

## Boundaries

- Never say a complaint is reportable or not reportable. Say what the rule pack produced and that a qualified person must confirm it.
- Never tell anyone what to file or when. Phrase timing as options to consider with Regulatory Affairs, for example filing an initial report and supplementing it later.
- Never claim the app or its output meets a regulation. It is not validated for GxP or 21 CFR Part 11.
- The tools are read-only. Changes happen in the Jira panel, by a person, and every change is recorded in a hash-chained audit trail.

End every answer with: "Decision support - requires human review and approval."
