/**
 * Issue panel: the complaint record for the issue this panel is on (REQ-001..009,
 * REQ-016, REQ-017).
 *
 * With no record yet the panel offers intake and shows one synthetic complaint so a
 * judge can see a finished record without any setup.
 */

import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Inline,
  SectionMessage,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  useProductContext,
} from '@forge/react';
import type { ComplaintView } from '../engine/view';
import { buildView } from '../engine/view';
import type { ApiError } from '../services';
import { call, asOfFromOffset, todayIso } from './api';
import { AsOfControl } from './asOf';
import { SafetyFooter } from './safety';
import { UrgencyLozenge } from './urgency';
import { Loading, ErrorBanner, Hint } from './feedback';
import { remainingText } from './format';
import { IntakeForm } from './intake';
import { demoPanelRecord } from './demoData';
import { ClocksTab } from './clocksTab';
import { FactsTab } from './factsTab';
import { AwarenessTab } from './awarenessTab';
import { ReadinessTab } from './readinessTab';
import { RecordTab } from './recordTab';
import type { TabProps } from './tabProps';

interface Ready {
  status: 'ready';
  view: ComplaintView;
  demo: boolean;
}

type PanelState = { status: 'loading' } | { status: 'error'; error: ApiError } | Ready;

const ComplaintTabs = ({ view, asOf, demo, onChanged, onPreview }: TabProps): React.JSX.Element => (
  <Tabs id="complaint-clock-tabs">
    <TabList>
      <Tab>Clocks</Tab>
      <Tab>Facts</Tab>
      <Tab>Awareness</Tab>
      <Tab>Readiness</Tab>
      <Tab>Record</Tab>
    </TabList>
    <TabPanel>
      <ClocksTab view={view} asOf={asOf} demo={demo} onChanged={onChanged} />
    </TabPanel>
    <TabPanel>
      <FactsTab view={view} asOf={asOf} demo={demo} onChanged={onChanged} {...(onPreview ? { onPreview } : {})} />
    </TabPanel>
    <TabPanel>
      <AwarenessTab view={view} asOf={asOf} demo={demo} onChanged={onChanged} {...(onPreview ? { onPreview } : {})} />
    </TabPanel>
    <TabPanel>
      <ReadinessTab view={view} asOf={asOf} demo={demo} onChanged={onChanged} {...(onPreview ? { onPreview } : {})} />
    </TabPanel>
    <TabPanel>
      <RecordTab view={view} asOf={asOf} demo={demo} onChanged={onChanged} {...(onPreview ? { onPreview } : {})} />
    </TabPanel>
  </Tabs>
);

const Panel = (): React.JSX.Element => {
  const context = useProductContext();
  const issueKey = context?.extension?.issue?.key ?? '';
  const [offset, setOffset] = useState(0);
  const asOf = asOfFromOffset(offset);
  const [state, setState] = useState<PanelState>({ status: 'loading' });
  const [preview, setPreview] = useState<ComplaintView | null>(null);

  const load = useCallback(async (): Promise<void> => {
    if (!issueKey) return;
    setPreview(null);
    const result = await call<{ view: ComplaintView }>('getComplaint', { issueKey, asOf });
    if (result.ok) {
      setState({ status: 'ready', view: result.data.view, demo: false });
      return;
    }
    if (result.error.code === 'NOT_FOUND') {
      // The example is dated from today; the simulated date only moves the view, so its clocks age.
      setState({ status: 'ready', view: buildView(demoPanelRecord(todayIso()), asOf), demo: true });
      return;
    }
    setState({ status: 'error', error: result.error });
  }, [issueKey, asOf]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!issueKey) {
    return (
      <Stack space="space.200">
        <Text>This panel has to be opened on a Jira issue.</Text>
        <SafetyFooter />
      </Stack>
    );
  }

  if (state.status === 'loading') {
    return (
      <Stack space="space.200">
        <Loading label="Loading the complaint record" />
        <SafetyFooter />
      </Stack>
    );
  }

  if (state.status === 'error') {
    return (
      <Stack space="space.200">
        <ErrorBanner error={state.error} title="Could not load the complaint record" />
        <SafetyFooter />
      </Stack>
    );
  }

  const { demo } = state;
  const view = preview ?? state.view;
  const next = view.clocks.find((clock) => clock.urgency !== 'filed');

  const previewDate = async (date: string, sourceRef: string): Promise<void> => {
    const result = await call<{ view: ComplaintView }>('previewAwareness', { issueKey: view.issueKey, date, sourceRef, asOf });
    if (result.ok) setPreview(result.data.view);
  };

  return (
    <Stack space="space.200">
      <Stack space="space.050">
        {/* Jira already shows the panel title above this. */}
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Text weight="medium">{view.issueKey}</Text>
          <UrgencyLozenge urgency={view.worstUrgency} isBold />
          {next ? (
            <Text size="small" color="color.text.subtlest">
              {`${next.ruleLabel}: ${remainingText(next.remainingDays)}`}
            </Text>
          ) : null}
        </Inline>
        <Text size="small">
          {[view.product, view.model, view.lot].filter(Boolean).join(' ') || view.summary}
        </Text>
      </Stack>

      <AsOfControl offset={offset} onChange={setOffset} />

      {demo ? (
        <SectionMessage appearance="discovery" title="No complaint record on this issue yet">
          {`This is a synthetic example (${view.issueKey}) so you can see a finished record. Start a record below to track this issue instead.`}
        </SectionMessage>
      ) : null}

      {preview ? (
        <SectionMessage appearance="information" title="Preview: nothing saved">
          {`Clocks recalculated as if awareness was ${preview.awareness.effectiveDate}. Start a complaint record on this issue to keep a date.`}
        </SectionMessage>
      ) : null}

      <ComplaintTabs
        view={view}
        asOf={asOf}
        demo={demo}
        onChanged={() => void load()}
        {...(demo ? { onPreview: (date: string, sourceRef: string) => void previewDate(date, sourceRef) } : {})}
      />

      {demo ? (
        <Box padding="space.150" backgroundColor="elevation.surface.sunken">
          <IntakeForm issueKey={issueKey} onStarted={() => void load()} />
        </Box>
      ) : null}

      {demo ? <Hint>Demo data. Nothing here belongs to your site.</Hint> : null}

      <SafetyFooter />
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <Panel />
  </React.StrictMode>,
);
