import type React from 'react';
import { Stack, Text } from '@forge/react';

/** Required wording from docs/SPEC.md §8.3. Never paraphrase. */
export const SafetyFooter = (): React.JSX.Element => (
  <Stack space="space.050">
    <Text size="small">Decision support - requires human review and approval.</Text>
    <Text size="small">Synthetic demo data. Not validated for GxP or 21 CFR Part 11.</Text>
  </Stack>
);
