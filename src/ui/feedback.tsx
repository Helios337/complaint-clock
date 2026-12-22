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
