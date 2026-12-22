/**
 * What every panel tab needs: the read model, the date the clocks are rendered at,
 * whether it is a synthetic example, and a way to reload after a change.
 */

import type { ComplaintView } from '../engine/view';

export interface TabProps {
  view: ComplaintView;
  /** The date the view was computed at, which the panel can simulate. */
  asOf: string;
  /** True on the example record: nothing can be written to a fixture. */
  demo: boolean;
  onChanged: () => void;
  /** Demo only: recalculate the example at a proposed awareness date, saving nothing. */
  onPreview?: (date: string, sourceRef: string) => void;
}
