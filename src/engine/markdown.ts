/**
 * Record export (REQ-014). One Markdown document a person can paste into a report,
 * a ticket or an email. It reports what the record says; it never asserts compliance.
 */

import type { ComplaintView } from './view';

const clockLine = (clock: ComplaintView['clocks'][number]): string => {
  const filed = clock.urgency === 'filed' ? `filed ${clock.filedAt ?? ''}`.trim() : `${clock.remainingDays} days remaining`;
  return `| ${clock.ruleLabel} | ${clock.jurisdiction} | ${clock.basisDate} | ${clock.dueDate} | ${clock.urgency} | ${filed} |`;
};

export const recordMarkdown = (view: ComplaintView): string => {
  const lines: string[] = [
    `# Complaint ${view.issueKey}`,
    '',
    `- Product: ${view.product || 'not recorded'} ${view.model ? `(${view.model})` : ''}`.trim(),
    `- Lot: ${view.lot || 'not recorded'}`,
    `- Country of incident: ${view.countryOfIncident || 'not recorded'}`,
    `- Jurisdictions: ${view.jurisdictions.join(', ')}`,
    `- Awareness date: ${view.awareness.effectiveDate} (claimed ${view.awareness.claimedDate}, source ${view.awareness.sourceRef})`,
    `- Awareness reason: ${view.awareness.reason || 'not recorded'}`,
    `- Worst urgency: ${view.worstUrgency}`,
    '',
    '## Clocks',
    '',
    '| Rule | Jurisdiction | Basis | Due | Urgency | State |',
    '| --- | --- | --- | --- | --- | --- |',
    ...view.clocks.map(clockLine),
    '',
    '## Confirmed facts',
    '',
    ...(view.facts.length === 0
      ? ['No facts confirmed yet.']
      : view.facts.map((fact) => `- **${fact.fact}**: ${String(fact.value)} - "${fact.quote}" (${fact.sourceRef})`)),
    '',
    '## Determination',
    '',
  ];

  if (view.determination) {
    lines.push(
      `- Outcome: ${view.determination.outcome} (${view.determination.reportable ? 'a report is required' : 'no report required'})`,
      `- Run at: ${view.determination.ranAt} by ${view.determination.ranBy}`,
      '',
      '| Rule | Applies | Reason |',
      '| --- | --- | --- |',
      ...view.determination.trace.map(
        (entry) => `| ${entry.ruleId} | ${entry.applies ? 'yes' : 'no'} | ${entry.reason.replace(/\|/g, '/')} |`,
      ),
    );
  } else {
    lines.push('No determination has been run on this record.');
  }

  lines.push(
    '',
    '## Readiness',
    '',
    `- ${view.readiness.done} of ${view.readiness.total} items complete.`,
    ...view.readiness.gaps.map((item) => `- Open: ${item.label}`),
    '',
    '## Options for Regulatory Affairs',
    '',
    ...view.readiness.options.map((option) => `- ${option}`),
    '',
    '---',
    '',
    'Decision support - requires human review and approval.',
    'Synthetic demo data. Not validated for GxP or 21 CFR Part 11.',
    '',
  );

  return lines.join('\n');
};
