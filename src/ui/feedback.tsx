/**
 * Loading, error and helper text shared by every screen.
 */

import React from 'react';
import { SectionMessage, Spinner, Text } from '@forge/react';
import type { ApiError } from '../services';

export const Loading = ({ label }: { label: string }): React.JSX.Element => <Spinner label={label} />;

export const ErrorBanner = ({
  error,
  title = 'That did not work',
}: {
  error: ApiError;
  title?: string;
}): React.JSX.Element => (
  <SectionMessage appearance="error" title={title}>
    {error.message}
  </SectionMessage>
);

export const Hint = ({ children }: { children: string }): React.JSX.Element => (
  <Text size="small" color="color.text.subtlest">
    {children}
  </Text>
);

/**
 * Helper text that sits in a row after a button, lozenge or other text. UI Kit adds a
 * 12px top margin to any paragraph that is not first in its row, which drops it below
 * its neighbours; a span is not a paragraph, so it stays centred.
 */
export const InlineHint = ({ children }: { children: string }): React.JSX.Element => (
  <Text as="span" size="small" color="color.text.subtlest">
    {children}
  </Text>
);
