# For judges: evaluate Complaint Clock in five minutes

Decision support only. Every date and determination needs a human to review and approve it.
The demo data is synthetic and the app is not validated for GxP or 21 CFR Part 11.

## 1. Install

Open the [Complaint Clock install link](https://developer.atlassian.com/console/install/afd1230e-d4d3-4074-9877-cc6562468429?signature=AYABePUH1b4VD%2FCj%2B70EI7kq%2F%2BEAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBLGVfiKe%2BFPl5pYgD2An%2BnQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDAdp%2BNc0tlDPRHKV3QIBEIA76PBCNdaUFfTfahwcaifK4%2BY7ZtNBcjQvYxZfKvPHvRZuH%2FW799mv6lH5exzrjER37yDuOnZIa6adPHoAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHTLf5IPpngHz64%2BCDsVVBiAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMe%2BArTHs4nXp7pW4AAgEQgDu94RUbD9MD%2FWm3rht%2Fq969eDa24rhp2MsatQ7%2F5Bh5zZ44pSWE%2F7JxmbTVaCfjcys4K1%2Fo3%2BZlIZWySgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAfxySNZQB7e0ouTspIQWZJ8AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy%2FaesQO6qAMyMx39ACARCAOyTRKCKJ5g858NwSd%2BuK60rxcYq0u%2BdQwqAfiXgDGe4FT8foFZkYhq3tyWFplEYULsrosc7yiieVG2XjAgAAAAAMAAAQAAAAAAAAAAAAAAAAANx5tptHuXH5w69YwLs4l0r%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADL8TL1pKo%2Fws6qH%2FJoVjZpZFGhcXUYTbwAIBw8WD8Cg1CUV%2FJB0OIlri%2FeSzS5EsgegUNKstYBDjHnzg4lUYiCO3Zc%3D&product=jira), press **Get app**, choose your Jira Cloud site and press **Install**.
You need to be an admin of that site.
Installing can take up to a minute: wait for "Installation successful" before opening the board, or Jira shows a 404 page.
Rovo is optional: it is needed only for the agent in step 4.
Nothing else has to be configured, and no data has to be seeded.

## 2. Path A: zero setup (2 minutes)

1. Go to **Apps -> Complaint Clock**. Twelve synthetic complaints appear, sorted worst first, with summary tiles: 2 breached, 3 critical, 2 warning, 2 watch, 2 on-track and 1 filed. A "Demo data" banner says the data is synthetic.
2. In the board's **Repeat failures** column, `CC-105`, `CC-109` and `CC-111` are marked as sharing a lot with two others: same device, same lot, same battery failure, six days apart.
3. Open **Apps -> Complaint Clock** again and press **+10 days** under *Simulate date*. `CC-104` moves from watch to critical. Press **+20 days**: it turns breached.

## 3. Path B: the awareness story (1 minute)

1. In the board, press **Today**, note that `CC-108` is due tomorrow and is critical.
2. Open any Jira issue in your site and open the **Complaint Clock** panel. With no record yet it shows synthetic complaint `CC-108` as a worked example, and the intake form to start your own.
3. Open the **Awareness** tab. The record was opened six days ago, so the clock is due tomorrow and marked critical.
4. The **Awareness Archaeologist** already found a comment from **18 days ago** quoting a field-service call that described the lead fracture. Press **Preview this date**.
5. The clocks recalculate from that earlier date: `CC-108` is now **breached by 11 days**, because the report was due days before anyone opened the record. The banner says the preview saved nothing; **Start complaint record** on your own issue is how a date is kept.

## 4. Rovo agent (1 minute, needs Rovo)

Press **Ask Rovo** in Jira's top bar, open the agent selector, search for **Complaint Clock Analyst**, and ask:

- "What is due in the next 7 days?"
- "What is the clock on CC-108?"
- "What is blocking filing for CC-112?"

The agent answers from the same records as the panel, cites the rule for every deadline, and ends with the safety line.

### 4b. The same tools over MCP (optional, needs Rovo)

The four actions are also published by a `rovo:mcp` module named **Complaint Clock**.

- **In Rovo Studio:** create a custom agent and add the Complaint Clock tools to it.
- **From an outside MCP client:** a site admin turns the tools on under *Atlassian Administration -> Apps -> Sites -> your site -> Connected apps -> Complaint Clock*. Then add `https://mcp.atlassian.com/forge/afd1230e-d4d3-4074-9877-cc6562468429` as a remote MCP server and load [`skills/complaint-clock/SKILL.md`](https://github.com/Helios337/complaint-clock/blob/main/skills/complaint-clock/SKILL.md) as a skill.

The tools run with the signed-in user's Jira permissions, the same as the panel.

## 5. Path C: a live complaint on your own issue (3 minutes)

1. Create an issue in any Jira project, then open the **Complaint Clock** panel on it.
2. Fill the intake form: device, model, lot, jurisdiction (US or EU), and press **Start complaint record**. A provisional clock appears, running from the most conservative rule for that jurisdiction.
3. **Facts** tab: press **Suggest facts from the issue**, confirm the suggestions you agree with, then press **Run determination**. Open **Show rule trace** to see every rule and why it did or did not apply.
4. **Readiness** tab: tick the items and set an investigation ETA to see the options to consider with Regulatory Affairs.
5. **Record** tab: press **Verify integrity** to recompute the hash chain, then **Show record as Markdown**.

## Known limitations

- The rule packs cover 21 CFR 803 and 806 and EU MDR Article 87 only.
- The app keeps one awareness date per complaint and applies it to every rule. 21 CFR 803.3 counts any employee's awareness for 30-day reports, but for 5-work-day remedial-action reports it counts awareness by supervisors and by people who handle adverse-event reports. For that rule the app can therefore show an earlier deadline than the regulation requires, so Regulatory Affairs should confirm which date applies.
- Reportability stays a human decision: the app shows what the rules produced and never files anything.
- Escalation comments and labels appear on real complaint records only; the demo complaints are not issues on your site.
- The scheduled job runs hourly and starts about five minutes after install.
- Complaint records follow Jira permissions: a person who cannot browse an issue cannot see or change its record, on the board, in the agent or over MCP.

Full detail is in `README.md` and `docs/SPEC.md`.
