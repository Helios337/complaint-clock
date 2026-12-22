/**
 * Board global page: mission control for every complaint, worst urgency first
 * (REQ-010). The times here come from the time travel control, so a judge can watch
 * the board tighten without waiting a week.
 */

import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  DynamicTable,
  EmptyState,
  Heading,
  Inline,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
} from '@forge/react';
import type { BoardTiles, ComplaintView } from '../engine/view';
import type { ApiError } from '../services';
import { call, asOfFromOffset } from './api';
import { AsOfControl } from './asOf';
import { SafetyFooter } from './safety';
import { UrgencyLozenge, urgencyLabel } from './urgency';
import { ErrorBanner, Hint } from './feedback';
import { remainingText } from './format';

interface BoardData {
  complaints: ComplaintView[];
  tiles: BoardTiles;
  truncated: boolean;
  demo: boolean;
}

type BoardState = { status: 'loading' } | { status: 'error'; error: ApiError } | { status: 'ready'; data: BoardData };

const TILES: readonly { key: keyof BoardTiles; urgency: ComplaintView['worstUrgency'] }[] = [
  { key: 'breached', urgency: 'breached' },
  { key: 'critical', urgency: 'critical' },
  { key: 'warning', urgency: 'warning' },
  { key: 'watch', urgency: 'watch' },
  { key: 'onTrack', urgency: 'on-track' },
  { key: 'filed', urgency: 'filed' },
];

const SummaryTile = ({
  label,
  value,
  urgency,
}: {
  label: string;
  value: number;
  urgency?: ComplaintView['worstUrgency'];
}): React.JSX.Element => (
  <Box padding="space.150" backgroundColor="elevation.surface.sunken">
    <Stack space="space.050">
      <Text size="small" color="color.text.subtlest">
        {label}
      </Text>
      <Inline space="space.100" alignBlock="center">
        <Heading as="h3" size="small">
          {String(value)}
        </Heading>
        {urgency ? <UrgencyLozenge urgency={urgency} /> : null}
      </Inline>
    </Stack>
  </Box>
);

const Summary = ({ tiles }: { tiles: BoardTiles }): React.JSX.Element => (
  <Inline space="space.100" shouldWrap>
    <SummaryTile label="Open complaints" value={tiles.total - tiles.filed} />
    {TILES.map((tile) => (
      <SummaryTile
        key={tile.key}
        label={urgencyLabel(tile.urgency)}
        value={tiles[tile.key]}
        urgency={tile.urgency}
      />
    ))}
  </Inline>
);

const failureModeOf = (view: ComplaintView): string => {
  const fact = view.facts.find((entry) => entry.fact === 'failure_mode');
  return fact ? String(fact.value) : '-';
};

const BoardTable = ({ complaints }: { complaints: ComplaintView[] }): React.JSX.Element => (
  <DynamicTable
    label="Complaints sorted by urgency"
    rowsPerPage={15}
    head={{ cells: [
      { key: 'complaint', content: 'Complaint' },
      { key: 'device', content: 'Device and lot' },
      { key: 'jurisdiction', content: 'Jurisdiction' },
      { key: 'due', content: 'Next due' },
      { key: 'remaining', content: 'Remaining' },
      { key: 'urgency', content: 'Urgency' },
      { key: 'cluster', content: 'Repeat failures' },
    ] }}
    emptyView={
      <EmptyState
        header="No complaints yet"
        description="Open any Jira issue and start a complaint record to see it here."
      />
    }
    rows={complaints.map((view) => ({
      key: view.issueKey,
      cells: [
        {
          key: 'complaint',
          content: (
            <Stack space="space.050">
              <Text weight="medium">{view.issueKey}</Text>
              <Text size="small" color="color.text.subtlest">
                {failureModeOf(view)}
              </Text>
            </Stack>
          ),
        },
        {
          key: 'device',
          content: [view.product, view.model, view.lot].filter(Boolean).join(' '),
        },
        { key: 'jurisdiction', content: view.jurisdictions.join(', ') },
        { key: 'due', content: view.nextDueDate ?? '-' },
        {
          key: 'remaining',
          content:
            view.nextRemainingDays === undefined ? '-' : remainingText(view.nextRemainingDays),
        },
        { key: 'urgency', content: <UrgencyLozenge urgency={view.worstUrgency} isBold /> },
        {
          key: 'cluster',
          content:
            view.clusterSize > 1 ? (
              <Lozenge appearance="information">
                {`Same lot as ${view.clusterSize - 1} other${view.clusterSize === 2 ? '' : 's'}`}
              </Lozenge>
            ) : (
              <Text size="small" color="color.text.subtlest">
                -
              </Text>
            ),
        },
      ],
    }))}
  />
);

const Board = (): React.JSX.Element => {
  const [offset, setOffset] = useState(0);
  const asOf = asOfFromOffset(offset);
  const [state, setState] = useState<BoardState>({ status: 'loading' });
  const [runNote, setRunNote] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    setState({ status: 'loading' });
    const result = await call<BoardData>('getBoard', { asOf });
    if (result.ok) setState({ status: 'ready', data: result.data });
    else setState({ status: 'error', error: result.error });
  }, [asOf]);

  useEffect(() => {
    void load();
  }, [load]);

  const runEscalation = useCallback(async (): Promise<void> => {
    setRunning(true);
    const result = await call<{ sent: unknown[]; failed: unknown[]; deferred: number }>('runEscalationNow', { asOf });
    setRunning(false);
    if (!result.ok) {
      setRunNote(`Escalation did not run: ${result.error.message}`);
      return;
    }
    const { sent, failed, deferred } = result.data;
    setRunNote(
      sent.length === 0
        ? 'Nothing to escalate: no clock changed level since the last run.'
        : `${sent.length} escalation${sent.length === 1 ? '' : 's'} posted${failed.length ? `, ${failed.length} failed` : ''}${deferred ? `, ${deferred} deferred` : ''}.`,
    );
  }, [asOf]);

  return (
    <Stack space="space.300">
      {/* Jira already renders the module title as the page heading. */}
      <Text>Regulatory clocks for medical-device complaints, counted from when you became aware.</Text>

      <Inline space="space.100" alignBlock="center" shouldWrap>
        <AsOfControl offset={offset} onChange={setOffset} />
        <Button spacing="compact" onClick={() => void load()}>
          Refresh
        </Button>
        <Button
          spacing="compact"
          isDisabled={running || (state.status === 'ready' && state.data.demo)}
          onClick={() => void runEscalation()}
        >
          Run escalation now
        </Button>
      </Inline>

      {runNote ? <Hint>{runNote}</Hint> : null}

      {state.status === 'loading' ? <Spinner label="Loading complaints" /> : null}

      {state.status === 'error' ? (
        <ErrorBanner error={state.error} title="Could not load complaints" />
      ) : null}

      {state.status === 'ready' ? (
        <Stack space="space.300">
          {state.data.demo ? (
            <SectionMessage appearance="discovery" title="Demo data">
              Twelve synthetic complaints, dated relative to today. Simulate a later date to watch
              their clocks run down. Start a record on any issue and this board shows your site instead.
            </SectionMessage>
          ) : null}
          <Summary tiles={state.data.tiles} />
          <BoardTable complaints={state.data.complaints} />
          {state.data.truncated ? (
            <Hint>The board shows the first 200 records. Older complaints are not listed.</Hint>
          ) : null}
        </Stack>
      ) : null}

      <SafetyFooter />
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <Board />
  </React.StrictMode>,
);
