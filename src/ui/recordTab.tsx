/**
 * Record tab: the audit trail with an integrity check (REQ-013) and the Markdown
 * export (REQ-014).
 *
 * A verified chain shows the stored events have not been edited through the app.
 * It is not a validation claim: see docs/SPEC.md §4.8.
 */

import React, { useState } from 'react';
import { Box, Button, CodeBlock, Inline, Lozenge, Stack, Text } from '@forge/react';
import type { ApiError } from '../services';
import type { AuditEvent } from '../engine/audit';
import { ActorLine } from './actor';
import { call } from './api';
import { factLabel, valueText } from './format';
import { ErrorBanner, Hint, InlineHint } from './feedback';
import type { TabProps } from './tabProps';

const ROWS: readonly { label: string; value: (view: TabProps['view']) => string }[] = [
  { label: 'Issue', value: (view) => view.issueKey },
  { label: 'Device', value: (view) => [view.product, view.model].filter(Boolean).join(' ') },
  { label: 'Lot', value: (view) => view.lot || '-' },
  { label: 'Country of incident', value: (view) => view.countryOfIncident || '-' },
  { label: 'Jurisdictions', value: (view) => view.jurisdictions.join(', ') },
  { label: 'Awareness date', value: (view) => view.awareness.effectiveDate },
  {
    label: 'Determination',
    value: (view) =>
      view.determination
        ? view.determination.reportable
          ? 'Reportable'
          : 'Not reportable'
        : 'Not run',
  },
  { label: 'Clocks filed', value: (view) => `${view.filedClocks} of ${view.clocks.length}` },
];

export const RecordTab = ({ view, asOf }: TabProps): React.JSX.Element => {
  const [events, setEvents] = useState<AuditEvent[] | null>(null);
  const [verified, setVerified] = useState<{ valid: boolean; checked: number; brokenAt?: number } | null>(null);
  const [markdown, setMarkdown] = useState('');
  const [postNote, setPostNote] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<ApiError | null>(null);

  const loadAudit = async (): Promise<void> => {
    setBusy('audit');
    setError(null);
    const result = await call<{ audit: AuditEvent[] }>('getRecord', { issueKey: view.issueKey });
    setBusy('');
    if (!result.ok) setError(result.error);
    else setEvents(result.data.audit);
  };

  const verify = async (): Promise<void> => {
    setBusy('verify');
    setError(null);
    const result = await call<{ valid: boolean; checked: number; brokenAt?: number }>('verifyAudit', {
      issueKey: view.issueKey,
    });
    setBusy('');
    if (!result.ok) setError(result.error);
    else setVerified(result.data);
  };

  const postComment = async (): Promise<void> => {
    setBusy('post');
    setError(null);
    setPostNote('');
    const result = await call<{ posted: boolean; message: string }>('postRecordComment', {
      issueKey: view.issueKey,
      asOf,
    });
    setBusy('');
    if (!result.ok) setError(result.error);
    else setPostNote(result.data.message);
  };

  const exportMarkdown = async (): Promise<void> => {
    setBusy('export');
    setError(null);
    const result = await call<{ markdown: string }>('exportRecord', {
      issueKey: view.issueKey,
      asOf,
    });
    setBusy('');
    if (!result.ok) setError(result.error);
    else setMarkdown(result.data.markdown);
  };

  return (
    <Stack space="space.200">
      <Box padding="space.150" backgroundColor="elevation.surface.sunken">
        <Stack space="space.100">
          {ROWS.map((row) => (
            <Inline key={row.label} space="space.100" alignBlock="center">
              <Text size="small" weight="medium">
                {`${row.label}: `}
              </Text>
              <Text as="span" size="small">{row.value(view)}</Text>
            </Inline>
          ))}
        </Stack>
      </Box>

      <Stack space="space.100">
        <Text weight="medium">Confirmed facts with evidence</Text>
        {view.facts.length === 0 ? (
          <Hint>No facts confirmed yet.</Hint>
        ) : (
          view.facts.map((fact) => (
            <Text key={fact.fact} size="small">
              {`${factLabel(fact.fact)}: ${valueText(fact.value)} - "${fact.quote}" (${fact.sourceRef})`}
            </Text>
          ))
        )}
      </Stack>

      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Text weight="medium">Audit trail</Text>
          <Button spacing="compact" isDisabled={busy === 'audit'} onClick={() => void loadAudit()}>
            Load audit trail
          </Button>
          <Button spacing="compact" isDisabled={busy === 'verify'} onClick={() => void verify()}>
            Verify integrity
          </Button>
        </Inline>
        {verified ? (
          <Inline space="space.100" alignBlock="center">
            <Lozenge appearance={verified.valid ? 'success' : 'danger'}>
              {verified.valid ? 'Chain verified' : `Broken at event ${verified.brokenAt ?? 0}`}
            </Lozenge>
            <InlineHint>{`${verified.checked} events checked`}</InlineHint>
          </Inline>
        ) : null}
        {events === null ? (
          <Hint>Every change to this record appends a hash-chained event.</Hint>
        ) : events.length === 0 ? (
          <Hint>No events recorded yet.</Hint>
        ) : (
          events.map((event) => (
            <ActorLine
              key={event.seq}
              before={`#${event.seq} ${event.at.slice(0, 16).replace('T', ' ')} ${event.action} by`}
              actor={event.actor}
            />
          ))
        )}
        {error ? <ErrorBanner error={error} /> : null}
      </Stack>

      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center">
          <Text weight="medium">Export</Text>
          <Button spacing="compact" isDisabled={busy === 'export'} onClick={() => void exportMarkdown()}>
            Show record as Markdown
          </Button>
          <Button
            spacing="compact"
            isDisabled={busy === 'post' || view.demo}
            onClick={() => void postComment()}
          >
            Post record as a comment
          </Button>
        </Inline>
        {postNote ? <Hint>{postNote}</Hint> : null}
        {markdown ? <CodeBlock text={markdown} language="markdown" /> : null}
      </Stack>
    </Stack>
  );
};
