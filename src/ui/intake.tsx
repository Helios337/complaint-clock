/**
 * Intake form (REQ-001). The first thing a person does on a Jira issue: say which
 * device, which lots, where it happened and which jurisdictions apply. The
 * awareness date defaults to the issue creation date; the Archaeologist can move it
 * later.
 */

import React, { useState } from 'react';
import { Button, Checkbox, Inline, Stack, Text, TextArea, Textfield } from '@forge/react';
import type { ApiError } from '../services';
import { call } from './api';
import { ErrorBanner, Hint } from './feedback';

const Field = ({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}): React.JSX.Element => (
  <Stack space="space.050">
    <Text size="small" weight="medium">
      {label}
    </Text>
    <Textfield
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(String(event.target.value ?? ''))}
    />
  </Stack>
);

export const IntakeForm = ({
  issueKey,
  onStarted,
}: {
  issueKey: string;
  onStarted: () => void;
}): React.JSX.Element => {
  const [product, setProduct] = useState('');
  const [model, setModel] = useState('');
  const [lot, setLot] = useState('');
  const [reportedBy, setReportedBy] = useState('');
  const [country, setCountry] = useState('');
  const [impact, setImpact] = useState('');
  const [us, setUs] = useState(true);
  const [eu, setEu] = useState(false);
  const [awarenessDate, setAwarenessDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const start = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const jurisdictions = [...(us ? ['US'] : []), ...(eu ? ['EU'] : [])];
    const result = await call('startComplaint', {
      issueKey,
      intake: {
        product,
        model,
        lot,
        reportedBy,
        countryOfIncident: country,
        patientImpact: impact,
        jurisdictions,
      },
      ...(awarenessDate ? { awarenessDate } : {}),
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onStarted();
  };

  return (
    <Stack space="space.150">
      <Field label="Product" value={product} onChange={setProduct} placeholder="e.g. InfuLine" />
      <Field label="Model" value={model} onChange={setModel} placeholder="e.g. IL-40" />
      <Field label="Lot" value={lot} onChange={setLot} placeholder="e.g. LOT-2026-0601" />
      <Field label="Reported by" value={reportedBy} onChange={setReportedBy} placeholder="Name or role" />
      <Field
        label="Country of incident"
        value={country}
        onChange={setCountry}
        placeholder="e.g. Ireland"
      />
      <Stack space="space.050">
        <Text size="small" weight="medium">
          Patient impact
        </Text>
        <TextArea
          placeholder="What happened to the patient, if anything?"
          value={impact}
          onChange={(event) => setImpact(String(event.target.value ?? ''))}
        />
      </Stack>
      <Stack space="space.050">
        <Text size="small" weight="medium">
          Jurisdictions
        </Text>
        <Inline space="space.150">
          <Checkbox label="US (FDA)" isChecked={us} onChange={(event) => setUs(Boolean(event.target.checked))} />
          <Checkbox label="EU (MDR)" isChecked={eu} onChange={(event) => setEu(Boolean(event.target.checked))} />
        </Inline>
        <Hint>Rule packs run for each jurisdiction the record covers.</Hint>
      </Stack>
      <Field
        label="Awareness date (optional)"
        value={awarenessDate}
        onChange={setAwarenessDate}
        placeholder="YYYY-MM-DD - defaults to the issue creation date"
      />
      {error ? <ErrorBanner error={error} title="Could not start the record" /> : null}
      <Inline space="space.100">
        <Button appearance="primary" isDisabled={busy} onClick={() => void start()}>
          Start complaint record
        </Button>
      </Inline>
    </Stack>
  );
};
