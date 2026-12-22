/**
 * Urgency presentation. The text label always carries the meaning; colour is
 * secondary reinforcement only, never the sole signal (docs/SPEC.md §8).
 */

import React from 'react';
import { Lozenge } from '@forge/react';
import type { BoardUrgency } from '../engine/types';

type LozengeAppearance = 'default' | 'warning' | 'success' | 'danger' | 'neutral' | 'information';

const LABEL: Record<BoardUrgency, string> = {
  breached: 'Breached',
  critical: 'Critical',
  warning: 'Warning',
  watch: 'Watch',
  'on-track': 'On track',
  undetermined: 'Undetermined',
  filed: 'Filed',
};

const APPEARANCE: Record<BoardUrgency, LozengeAppearance> = {
  breached: 'danger',
  critical: 'warning',
  warning: 'information',
  watch: 'neutral',
  'on-track': 'success',
  undetermined: 'default',
  filed: 'success',
};

export const urgencyLabel = (urgency: BoardUrgency): string => LABEL[urgency];

export const UrgencyLozenge = ({
  urgency,
  isBold = false,
}: {
  urgency: BoardUrgency;
  isBold?: boolean;
}): React.JSX.Element => (
  <Lozenge appearance={APPEARANCE[urgency]} isBold={isBold}>
    {LABEL[urgency]}
  </Lozenge>
);
