# Privacy policy - Complaint Clock

Last updated: 22 December 2026.

Complaint Clock is an Atlassian Forge app for Jira Cloud, built for the Codegeist 2026 hackathon.
It is decision support only and is not validated for GxP or 21 CFR Part 11.

## What the app stores

The app stores a complaint record only when a person presses **Start complaint record** on a Jira issue.
A record contains:

- the Jira issue key and what was typed into the intake form: product, model, lot, who reported the complaint, country, a summary and the patient impact;
- awareness dates, confirmed facts and the short quotes from the issue or its comments that support them;
- the determination, clocks, readiness checklist and filing references;
- an audit log of changes.

Records and the audit log include the **Atlassian account ID** of the person who made each change.
The app does not store that person's name, email address or picture. Jira shows the name when the page is opened.

The intake form has free-text fields. Do not enter patient names or other data that identifies a patient.

## Where it is stored

Everything is kept in Forge storage, which is hosted by Atlassian.
The app has no servers or databases of its own, and it sends no data to any address outside Atlassian.

## Who can see it

Before showing or changing a record, the app asks Jira whether the signed-in person can browse that issue.
The board, the Rovo agent and the MCP tools list only complaints in projects that person can browse.

If a site uses Rovo, the answers from the app's read-only actions are processed by Atlassian's Rovo service.
If a site administrator connects an outside AI client to the app's MCP tools, those answers also go to that client.
External MCP access is off until an administrator turns it on.

## What the app does in Jira

It reads issue summaries, descriptions and comments, adds labels that start with `cc-`, and posts escalation and record comments.

## App logs

The app writes short technical logs to Atlassian's Forge logging service, and the developer uses them only to find and fix faults.
They hold error codes and messages, which can include a Jira issue key, and counts of how many escalations were sent.
The app does not write complaint text, intake answers or account IDs to its logs.
A site administrator can turn off the developer's access to logs in Atlassian Administration.

## Tracking and sale of data

The app has no analytics, advertising or tracking, and data is never sold.

## Retention and deletion

Records stay in Forge storage until the app is uninstalled.
After that, Atlassian deletes the app's storage under its own Forge retention rules.
Labels and comments that the app added to Jira issues stay in Jira until someone removes them.
There is no button to delete a single record. To ask for one to be deleted, use the support contact on the app's installation page.

## Contact

Use the support contact shown on the app's installation page.
