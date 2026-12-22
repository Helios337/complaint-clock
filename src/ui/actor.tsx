/**
 * Who did something. Real people show by name through the UI Kit User component, which
 * respects their profile visibility; labels the app wrote ("system", "demo") show as text.
 */

import React from 'react';
import { Inline, User } from '@forge/react';
import { Hint, InlineHint } from './feedback';
import { isAccountId } from './format';

export const ActorLine = ({ actor, before = '', after = '' }: { actor: string; before?: string; after?: string }): React.JSX.Element =>
  isAccountId(actor) ? (
    <Inline space="space.050" alignBlock="center" shouldWrap>
      {before ? <Hint>{before}</Hint> : null}
      <User accountId={actor} />
      {after ? <InlineHint>{after}</InlineHint> : null}
    </Inline>
  ) : (
    <Hint>{[before, actor, after].filter(Boolean).join(' ')}</Hint>
  );
