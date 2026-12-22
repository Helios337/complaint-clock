/**
 * Time travel control (REQ-016). It only changes the `asOf` the UI passes to
 * resolvers, so nothing is written to a record when a judge simulates a date.
 */

import React from 'react';
import { Button, Inline, Text } from '@forge/react';
import { AS_OF_STEPS, asOfFromOffset } from './api';

export const AsOfControl = ({
  offset,
  onChange,
}: {
  offset: number;
  onChange: (offset: number) => void;
}): React.JSX.Element => (
  <Inline space="space.100" alignBlock="center" shouldWrap>
    <Text weight="medium">
      Simulate date
    </Text>
    {AS_OF_STEPS.map((step) => (
      <Button
        key={step}
        appearance={step === offset ? 'primary' : 'default'}
        spacing="compact"
        onClick={() => onChange(step)}
      >
        {step === 0 ? 'Today' : `+${step} days`}
      </Button>
    ))}
    {/* A span: see InlineHint in feedback.tsx. Medium size, to match the buttons beside it. */}
    <Text as="span" color="color.text.subtle">
      {`Showing ${asOfFromOffset(offset)}`}
    </Text>
  </Inline>
);
