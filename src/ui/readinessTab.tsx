/**
 * Readiness tab: what still gates a filing, why each item matters, and the
 * critical-path advisory with the investigation ETA (REQ-008, REQ-009).
 *
 * The advisory lists options to consider with Regulatory Affairs. It never
 * instructs anyone.
 */

import React, { useState } from 'react';
import { Box, Button, Checkbox, Inline, Lozenge, Stack, Text, Textfield } from '@forge/react';
import type { ApiError } from '../services';
import { gapDetail } from '../engine/readiness';
import { call } from './api';
import { ErrorBanner, Hint, InlineHint } from './feedback';
import type { TabProps } from './tabProps';

export const ReadinessTab = ({ view, demo, onChanged }: TabProps): React.JSX.Element => {
  const [busy, setBusy] = useState('');
  const [eta, setEta] = useState(view.investigationEta ?? '');
  const [error, setError] = useState<ApiError | null>(null);

  const update = async (payload: Record<string, unknown>): Promise<void> => {
    setBusy(String(payload.id ?? 'eta'));
    setError(null);
    const result = await call('updateReadiness', { issueKey: view.issueKey, ...payload });
    setBusy('');
    if (!result.ok) setError(result.error);
    else onChanged();
  };

  const report = view.readiness;

  return (
    <Stack space="space.200">
      <Stack space="space.050">
        <Text weight="medium">
          {report.complete
            ? 'Every readiness item is complete.'
            : `${report.done} of ${report.total} readiness items complete.`}
        </Text>
        <Hint>Complete means ready for Regulatory Affairs review, not approved for filing.</Hint>
      </Stack>

      <Stack space="space.100">
        {report.items.map((item) => {
          const detail = gapDetail(item);
          return (
            <Inline key={item.id} space="space.100" alignBlock="center" shouldWrap>
              <Checkbox
                isChecked={item.done}
                isDisabled={demo || busy === item.id}
                label={item.label}
                onChange={(event) => void update({ items: [{ id: item.id, done: Boolean(event.target.checked) }] })}
              />
              {item.done ? null : <InlineHint>{detail.why}</InlineHint>}
            </Inline>
          );
        })}
      </Stack>

      <Stack space="space.100">
        <Text weight="medium">Investigation ETA</Text>
        <Hint>The date the manufacturer expects to close the investigation. It drives the advisory below.</Hint>
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Textfield
            placeholder="YYYY-MM-DD"
            width="medium"
            value={eta}
            isDisabled={demo}
            onChange={(event) => setEta(String(event.target.value ?? ''))}
          />
          <Button
            spacing="compact"
            isDisabled={demo || busy === 'eta'}
            onClick={() => void update({ investigationEta: eta })}
          >
            Save ETA
          </Button>
        </Inline>
      </Stack>

      <Box padding="space.150" backgroundColor="elevation.surface.sunken">
        <Stack space="space.100">
          <Inline space="space.100" alignBlock="center">
            <Text weight="medium">Options to consider with Regulatory Affairs</Text>
            <Lozenge appearance={report.complete ? 'success' : 'information'}>
              {report.complete ? 'Nothing gating' : `${report.gaps.length} open`}
            </Lozenge>
          </Inline>
          {report.options.map((option) => (
            <Text key={option} size="small">
              {option}
            </Text>
          ))}
        </Stack>
      </Box>

      {error ? <ErrorBanner error={error} title="Could not update readiness" /> : null}
    </Stack>
  );
};
