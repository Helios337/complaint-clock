/**
 * Tamper-evident audit log (REQ-013). Each event hashes its own payload together
 * with the previous hash, so changing any stored event breaks the chain from there
 * on. This is evidence of change, not a validation claim.
 */

import { createHash } from 'node:crypto';

export const GENESIS_HASH = '0'.repeat(64);

export interface AuditEvent {
  seq: number;
  at: string;
  actor: string;
  action: string;
  detail: unknown;
  prevHash: string;
  hash: string;
}

export interface AuditVerification {
  valid: boolean;
  checked: number;
  /** 1-based position of the first event whose hash or link does not verify. */
  brokenAt?: number;
}

/** Deterministic JSON: object keys sorted at every level, so hashes are stable. */
export const canonicalJson = (value: unknown): string => {
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk);
    if (node && typeof node === 'object') {
      const entries = Object.entries(node as Record<string, unknown>)
        .filter(([, entry]) => entry !== undefined)
        .sort(([a], [b]) => a.localeCompare(b));
      return Object.fromEntries(entries.map(([key, entry]) => [key, walk(entry)]));
    }
    return node;
  };
  return JSON.stringify(walk(value));
};

export const hashEvent = (
  prevHash: string,
  event: Omit<AuditEvent, 'prevHash' | 'hash'>,
): string =>
  createHash('sha256')
    .update(prevHash)
    .update('\n')
    .update(
      canonicalJson({
        seq: event.seq,
        at: event.at,
        actor: event.actor,
        action: event.action,
        detail: event.detail,
      }),
    )
    .digest('hex');

export interface AuditAppend {
  at: string;
  actor: string;
  action: string;
  detail?: unknown;
}

/** Appends one event. Returns a new array; the input is never mutated. */
export const appendAuditEvent = (
  events: readonly AuditEvent[],
  append: AuditAppend,
): AuditEvent[] => {
  const prev = events[events.length - 1];
  const payload = {
    seq: events.length + 1,
    at: append.at,
    actor: append.actor,
    action: append.action,
    detail: append.detail ?? null,
  };
  const prevHash = prev ? prev.hash : GENESIS_HASH;
  return [...events, { ...payload, prevHash, hash: hashEvent(prevHash, payload) }];
};

/** Recomputes the whole chain. Any edit, removal or reorder shows up here. */
export const verifyAuditChain = (events: readonly AuditEvent[]): AuditVerification => {
  let prevHash = GENESIS_HASH;
  for (let index = 0; index < events.length; index += 1) {
    const event = events[index];
    const expected =
      event.seq === index + 1 && event.prevHash === prevHash
        ? hashEvent(prevHash, event)
        : undefined;
    if (expected !== event.hash) {
      return { valid: false, checked: index, brokenAt: index + 1 };
    }
    prevHash = event.hash;
  }
  return { valid: true, checked: events.length };
};
