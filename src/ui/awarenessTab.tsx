/**
 * Awareness tab: the date the clocks count from, and the Awareness Archaeologist
 * (REQ-004). Every candidate shows the sentence it was read from, so a person can
 * judge it instead of trusting a date.
 */

import React, { useState } from 'react';
import { Box, Button, EmptyState, Inline, Lozenge, Stack, Tag, Text, TextArea, Textfield } from '@forge/react';
import type { ApiError } from '../services';
import type { AwarenessCandidate, ComplaintRecord } from '../engine/types';
import { ActorLine } from './actor';
import { call } from './api';
import { ErrorBanner, Hint } from './feedback';
import type { TabProps } from './tabProps';

const CandidateCard = ({
  issueKey,
  candidate,
  earliest,
  onChanged,
  onPreview,
}: {
  issueKey: string;
  candidate: AwarenessCandidate;
  earliest?: string;
  onChanged: () => void;
  onPreview?: (date: string, sourceRef: string) => void;
}): React.JSX.Element => {
  const [picking, setPicking] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const laterThanEarliest = Boolean(earliest && candidate.date > earliest);

  const apply = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const result = await call<{ record: ComplaintRecord }>('setAwareness', {
      issueKey,
      date: candidate.date,
      reason,
      sourceRef: candidate.sourceRef,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setPicking(false);
    onChanged();
  };

  return (
    <Box padding="space.150" backgroundColor="elevation.surface.sunken">
      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Text weight="medium">{candidate.date}</Text>
          {candidate.recommended ? <Tag text="Earliest evidence" /> : null}
          {candidate.ambiguous ? <Lozenge appearance="warning">Ambiguous date</Lozenge> : null}
        </Inline>
        <Text size="small">&ldquo;{candidate.quote}&rdquo;</Text>
        <Hint>
          {candidate.ambiguous && candidate.readings
            ? `${candidate.sourceRef} - read as ${candidate.readings.join(' or ')}`
            : candidate.sourceRef}
        </Hint>
        {onPreview ? (
          <Inline space="space.100">
            <Button spacing="compact" onClick={() => onPreview(candidate.date, candidate.sourceRef)}>
              Preview this date
            </Button>
          </Inline>
        ) : null}
        {picking ? (
          <Stack space="space.100">
            <TextArea
              placeholder={
                laterThanEarliest
                  ? 'Why is this the date to use, rather than the earliest evidence?'
                  : 'Why this date? (optional)'
              }
              value={reason}
              onChange={(event) => setReason(String(event.target.value ?? ''))}
            />
            {laterThanEarliest ? (
              <Hint>A reason is required when the date is later than the earliest evidence.</Hint>
            ) : null}
            <Inline space="space.100">
              <Button appearance="primary" spacing="compact" isDisabled={busy} onClick={() => void apply()}>
                Set awareness date
              </Button>
              <Button spacing="compact" onClick={() => setPicking(false)}>
                Cancel
              </Button>
            </Inline>
          </Stack>
        ) : onPreview ? null : (
          <Inline space="space.100">
            <Button spacing="compact" onClick={() => setPicking(true)}>
              Use this date
            </Button>
          </Inline>
        )}
        {error ? <ErrorBanner error={error} title="Could not set the awareness date" /> : null}
      </Stack>
    </Box>
  );
};

export const AwarenessTab = ({ view, demo, onChanged, onPreview }: TabProps): React.JSX.Element => {
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [manual, setManual] = useState('');
  const [manualReason, setManualReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const earliest = view.evidence[0]?.date;

  const scan = async (): Promise<void> => {
    setScanning(true);
    setError(null);
    const result = await call('getAwarenessCandidates', { issueKey: view.issueKey });
    setScanning(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setScanned(true);
    onChanged();
  };

  const applyManual = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const result = await call('setAwareness', {
      issueKey: view.issueKey,
      date: manual,
      reason: manualReason,
      sourceRef: 'panel',
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setManual('');
    setManualReason('');
    onChanged();
  };

  return (
    <Stack space="space.200">
      <Stack space="space.050">
        <Text weight="medium">Clocks count from {view.awareness.effectiveDate}</Text>
        <ActorLine actor={view.awareness.setBy} after={`- ${view.awareness.reason}`} />
        {view.awareness.claimedDate !== view.awareness.effectiveDate ? (
          <Hint>{`Originally recorded as ${view.awareness.claimedDate}`}</Hint>
        ) : null}
      </Stack>

      {demo ? (
        <Hint>
          The example already carries the evidence the Archaeologist found. Press Preview this date
          to see the clocks that follow, then start a real complaint record to save a date.
        </Hint>
      ) : (
        <Inline space="space.100">
          <Button spacing="compact" isDisabled={scanning} onClick={() => void scan()}>
            Scan the issue for earlier evidence
          </Button>
        </Inline>
      )}

      {view.evidence.length === 0 ? (
        <EmptyState
          header={scanned ? 'No earlier evidence found' : 'Not scanned yet'}
          description={
            scanned
              ? 'No date in the issue or its comments is earlier than the record. If someone knew sooner, set the date by hand below.'
              : 'Scan the issue and its comments: someone may have known about this before the complaint was logged, and logging late does not move the date.'
          }
        />
      ) : (
        <Stack space="space.100">
          <Text weight="medium">Dates found in the issue text</Text>
          {view.evidence.map((candidate) => (
            <CandidateCard
              key={`${candidate.date}-${candidate.sourceRef}`}
              issueKey={view.issueKey}
              candidate={candidate}
              earliest={earliest}
              onChanged={onChanged}
              {...(onPreview ? { onPreview } : {})}
            />
          ))}
        </Stack>
      )}

      {demo ? null : (
        <Stack space="space.100">
          <Text weight="medium">Or set a date by hand</Text>
          <Textfield
            placeholder="YYYY-MM-DD"
            value={manual}
            onChange={(event) => setManual(String(event.target.value ?? ''))}
          />
          <TextArea
            placeholder="Why this date? (required when it is later than the earliest evidence)"
            value={manualReason}
            onChange={(event) => setManualReason(String(event.target.value ?? ''))}
          />
          <Inline space="space.100">
            <Button appearance="primary" spacing="compact" isDisabled={busy} onClick={() => void applyManual()}>
              Set awareness date
            </Button>
          </Inline>
        </Stack>
      )}

      {error ? <ErrorBanner error={error} title="Could not set the awareness date" /> : null}
    </Stack>
  );
};
