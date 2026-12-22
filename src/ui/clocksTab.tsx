/**
 * Clocks tab: every deadline for this complaint, its urgency, how far into the
 * window it is, filing, and new information that can move a deadline (REQ-007,
 * REQ-009).
 */

import React, { useState } from 'react';
import {
  Box,
  Button,
  EmptyState,
  Inline,
  Lozenge,
  ProgressBar,
  Stack,
  TextArea,
  Textfield,
  Text,
} from '@forge/react';
import type { ApiError } from '../services';
import type { ClockView } from '../engine/view';
import { call, todayIso } from './api';
import { clockStateText, progressText, remainingText } from './format';
import { ErrorBanner, Hint, InlineHint } from './feedback';
import { UrgencyLozenge } from './urgency';
import type { TabProps } from './tabProps';

const ClockCard = ({
  issueKey,
  clock,
  demo,
  onChanged,
}: {
  issueKey: string;
  clock: ClockView;
  demo: boolean;
  onChanged: () => void;
}): React.JSX.Element => {
  const [filing, setFiling] = useState(false);
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const file = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const result = await call('markFiled', {
      issueKey,
      clockId: clock.id,
      filedAt: todayIso(),
      reference,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setFiling(false);
    setReference('');
    onChanged();
  };

  return (
    <Box padding="space.150" backgroundColor="elevation.surface.sunken">
      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center" spread="space-between">
          <Text weight="medium">{clock.ruleLabel}</Text>
          <UrgencyLozenge urgency={clock.filedAt ? 'filed' : clock.urgency} isBold />
        </Inline>
        <Hint>{clock.citation}</Hint>
        <Inline space="space.100" shouldWrap>
          <Text size="small">
            {clock.jurisdiction} - counted from {clock.basisDate}, due {clock.dueDate}
          </Text>
        </Inline>
        <Text size="small" weight="medium">
          {clock.filedAt ? `Filed ${clock.filedAt}${clock.filingReference ? ` (${clock.filingReference})` : ''}` : remainingText(clock.remainingDays)}
        </Text>
        <ProgressBar value={clock.progress} ariaLabel={`${clock.ruleLabel} window elapsed`} />
        <Inline space="space.100" alignBlock="center" spread="space-between">
          <Inline space="space.100" alignBlock="center">
            <Text size="small" color="color.text.subtlest">
              {progressText(clock)}
            </Text>
            <Lozenge appearance={clock.state === 'provisional' ? 'moved' : 'success'}>
              {clockStateText(clock.state)}
            </Lozenge>
          </Inline>
          {!demo && !clock.filedAt ? (
            <Button spacing="compact" onClick={() => setFiling(!filing)} isDisabled={busy}>
              Mark filed
            </Button>
          ) : null}
        </Inline>
        {filing ? (
          <Stack space="space.100">
            <Textfield
              placeholder="Filing reference (optional)"
              value={reference}
              onChange={(event) => setReference(String(event.target.value ?? ''))}
            />
            <Inline space="space.100">
              <Button appearance="primary" spacing="compact" isDisabled={busy} onClick={() => void file()}>
                Save filing
              </Button>
              <Button spacing="compact" onClick={() => setFiling(false)}>
                Cancel
              </Button>
            </Inline>
          </Stack>
        ) : null}
        {error ? <ErrorBanner error={error} title="Could not record the filing" /> : null}
      </Stack>
    </Box>
  );
};

const NewInformation = ({ view, onChanged }: TabProps): React.JSX.Element => {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [saved, setSaved] = useState(false);

  const save = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const result = await call('recordNewInfo', { issueKey: view.issueKey, date, note });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSaved(true);
    setNote('');
    onChanged();
  };

  return (
    <Stack space="space.150">
      <Inline space="space.100" alignBlock="center">
        <Button spacing="compact" onClick={() => setOpen(!open)}>
          New information arrived
        </Button>
        <InlineHint>
          New findings can start a supplemental 30 day clock from the date you learned them.
        </InlineHint>
      </Inline>
      {saved ? (
        <Text size="small" weight="medium">
          New information recorded. Clocks were recomputed.
        </Text>
      ) : null}
      {open ? (
        <Stack space="space.100">
          <Textfield
            placeholder="YYYY-MM-DD"
            value={date}
            onChange={(event) => setDate(String(event.target.value ?? ''))}
          />
          <TextArea
            placeholder="What changed, and on what evidence?"
            value={note}
            onChange={(event) => setNote(String(event.target.value ?? ''))}
          />
          <Inline space="space.100">
            <Button appearance="primary" spacing="compact" isDisabled={busy} onClick={() => void save()}>
              Save new information
            </Button>
            <Button spacing="compact" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </Inline>
        </Stack>
      ) : null}
      {error ? <ErrorBanner error={error} title="Could not record the change" /> : null}
    </Stack>
  );
};

export const ClocksTab = (props: TabProps): React.JSX.Element => {
  const { view, demo, onChanged } = props;

  if (view.clocks.length === 0) {
    return (
      <EmptyState
        header="No clocks yet"
        description="Confirm the facts, then run the determination to start the regulatory clocks."
      />
    );
  }

  return (
    <Stack space="space.200">
      {!view.determination ? (
        <Text size="small" color="color.text.subtlest">
          These clocks are provisional: they use the most conservative rule in each jurisdiction
          until a determination replaces them.
        </Text>
      ) : null}
      {view.clocks.map((clock) => (
        <ClockCard
          key={clock.id}
          issueKey={view.issueKey}
          clock={clock}
          demo={demo}
          onChanged={onChanged}
        />
      ))}
      {demo ? null : <NewInformation {...props} />}
    </Stack>
  );
};
