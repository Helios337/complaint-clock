/**
 * Facts tab: evidence-linked fact suggestions, what has been confirmed, and the
 * determination with its full rule trace (REQ-005, REQ-006).
 *
 * The rules decide; a person confirms. Nothing here writes a fact the issue text
 * does not support, because the backend re-checks every quote.
 */

import React, { useState } from 'react';
import { Box, Button, EmptyState, Inline, Lozenge, Stack, Text } from '@forge/react';
import type { ApiError } from '../services';
import type { FactSuggestion } from '../engine/types';
import { missingRequiredFacts } from '../engine/facts';
import { ruleLabel } from '../engine/packs';
import { ActorLine } from './actor';
import { call } from './api';
import { factLabel, valueText } from './format';
import { ErrorBanner, Hint, InlineHint } from './feedback';
import { UrgencyLozenge } from './urgency';
import type { TabProps } from './tabProps';

const SuggestionCard = ({
  issueKey,
  suggestion,
  onChanged,
}: {
  issueKey: string;
  suggestion: FactSuggestion;
  onChanged: () => void;
}): React.JSX.Element => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const confirm = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const result = await call('confirmFacts', {
      issueKey,
      facts: [
        {
          fact: suggestion.fact,
          value: suggestion.value,
          quote: suggestion.quote,
          sourceRef: suggestion.sourceRef,
        },
      ],
    });
    setBusy(false);
    if (!result.ok) setError(result.error);
    else onChanged();
  };

  return (
    <Box padding="space.150" backgroundColor="elevation.surface.sunken">
      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center" spread="space-between">
          <Text weight="medium">{factLabel(suggestion.fact)}</Text>
          <Button appearance="primary" spacing="compact" isDisabled={busy} onClick={() => void confirm()}>
            Confirm
          </Button>
        </Inline>
        <Text>{valueText(suggestion.value)}</Text>
        <Text size="small">&ldquo;{suggestion.quote}&rdquo;</Text>
        <Hint>{`${suggestion.sourceRef} - confidence ${Math.round(suggestion.confidence * 100)}%`}</Hint>
        {error ? <ErrorBanner error={error} title="Could not confirm this fact" /> : null}
      </Stack>
    </Box>
  );
};

export const FactsTab = ({ view, demo, onChanged }: TabProps): React.JSX.Element => {
  const [scanning, setScanning] = useState(false);
  const [running, setRunning] = useState(false);
  const [showTrace, setShowTrace] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [ranMessage, setRanMessage] = useState('');

  const missing = missingRequiredFacts(view.facts);
  const toSuggest = view.suggestions.filter(
    (suggestion) => !view.facts.some((fact) => fact.fact === suggestion.fact),
  );

  const scan = async (): Promise<void> => {
    setScanning(true);
    setError(null);
    const result = await call('getFactSuggestions', { issueKey: view.issueKey });
    setScanning(false);
    if (!result.ok) setError(result.error);
    else onChanged();
  };

  const determine = async (): Promise<void> => {
    setRunning(true);
    setError(null);
    const result = await call<{ determination: { reportable: boolean } }>('runDetermination', {
      issueKey: view.issueKey,
    });
    setRunning(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setRanMessage(
      result.data.determination.reportable
        ? 'Determination recorded: reportable. Clocks now count from the awareness date with the rules the facts select.'
        : 'Determination recorded: not reportable. Provisional clocks stay visible until facts change.',
    );
    onChanged();
  };

  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Button spacing="compact" isDisabled={scanning || demo} onClick={() => void scan()}>
          Suggest facts from the issue
        </Button>
        <Button
          appearance="primary"
          spacing="compact"
          isDisabled={running || demo || missing.length > 0}
          onClick={() => void determine()}
        >
          Run determination
        </Button>
        {missing.length > 0 ? <InlineHint>{`Still needed: ${missing.map(factLabel).join(', ')}`}</InlineHint> : null}
      </Inline>

      {error ? <ErrorBanner error={error} /> : null}
      {ranMessage ? <Text size="small" weight="medium">{ranMessage}</Text> : null}

      {view.determination ? (
        <Box padding="space.150" backgroundColor="elevation.surface.sunken">
          <Stack space="space.100">
            <Inline space="space.100" alignBlock="center">
              <Text weight="medium">
                {view.determination.reportable ? 'Reportable' : 'Not reportable'}
              </Text>
              <Lozenge appearance={view.determination.reportable ? 'warning' : 'success'}>
                {view.determination.reportable ? 'Clocks running' : 'No filing required'}
              </Lozenge>
              <UrgencyLozenge urgency={view.worstUrgency} />
            </Inline>
            <ActorLine before={`Ran ${view.determination.ranAt.slice(0, 10)} by`} actor={view.determination.ranBy} />
            {view.determination.stale ? (
              <Text size="small" color="color.text.subtlest">
                A fact changed after this determination ran. Run it again to refresh the clocks.
              </Text>
            ) : null}
            <Inline space="space.100">
              <Button spacing="compact" onClick={() => setShowTrace(!showTrace)}>
                {showTrace ? 'Hide rule trace' : `Show rule trace (${view.determination.trace.length})`}
              </Button>
            </Inline>
            {showTrace
              ? view.determination.trace.map((entry, index) => (
                  <Stack key={`${entry.ruleId}-${index}`} space="space.050">
                    <Inline space="space.100" alignBlock="center">
                      <Lozenge appearance={entry.applies ? 'success' : 'default'}>
                        {entry.applies ? 'Applies' : 'Does not apply'}
                      </Lozenge>
                      <Text as="span" size="small" weight="medium">
                        {ruleLabel(entry.ruleId)}
                      </Text>
                      <InlineHint>{entry.citation}</InlineHint>
                    </Inline>
                    <Text as="span" size="small">{entry.reason}</Text>
                  </Stack>
                ))
              : null}
          </Stack>
        </Box>
      ) : null}

      {view.facts.length === 0 ? (
        <EmptyState
          header="No confirmed facts"
          description="Facts come from the issue text with the quote that supports them. Confirm at least the outcome and whether the device malfunctioned."
        />
      ) : (
        <Stack space="space.100">
          <Text weight="medium">Confirmed facts</Text>
          {view.facts.map((fact) => (
            <Box key={fact.fact} padding="space.100" backgroundColor="elevation.surface.sunken">
              <Stack space="space.050">
                <Text size="small" weight="medium">{factLabel(fact.fact)}</Text>
                <Text size="small">{valueText(fact.value)}</Text>
                <Hint>{`"${fact.quote}" (${fact.sourceRef})`}</Hint>
              </Stack>
            </Box>
          ))}
        </Stack>
      )}

      {toSuggest.length > 0 ? (
        <Stack space="space.100">
          <Text weight="medium">Suggested from the issue text</Text>
          {toSuggest.map((suggestion) => (
            <SuggestionCard
              key={suggestion.fact}
              issueKey={view.issueKey}
              suggestion={suggestion}
              onChanged={onChanged}
            />
          ))}
        </Stack>
      ) : null}
    </Stack>
  );
};
