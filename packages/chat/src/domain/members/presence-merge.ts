import type { Presence, PresenceState } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";

export const AVAZAL_FRESH_MS = 60_000;
const PROVIDER_FRESH_MS = 5 * 60_000;

export interface PresenceRecord {
  readonly avazalSeenAt: Date | null;
  readonly dndUntil: Date | null;
  readonly inCall: boolean;
  readonly providerCheckedAt: Date | null;
  readonly providerState: PresenceState | null;
}

const within = (at: Date | null, now: Date, windowMs: number): at is Date =>
  at !== null && now.getTime() - at.getTime() <= windowMs;

export const mergePresence = (
  memberId: ExternalId,
  record: PresenceRecord,
  now: Date
): Presence => {
  const dndUntil =
    record.dndUntil !== null && record.dndUntil > now ? record.dndUntil : null;
  const base = { memberId, inCall: record.inCall, dndUntil };
  if (within(record.avazalSeenAt, now, AVAZAL_FRESH_MS)) {
    return {
      ...base,
      state: "active",
      source: "avazal",
      checkedAt: record.avazalSeenAt,
    };
  }
  if (
    record.providerState !== null &&
    within(record.providerCheckedAt, now, PROVIDER_FRESH_MS)
  ) {
    return {
      ...base,
      state: record.providerState,
      source: "provider",
      checkedAt: record.providerCheckedAt,
    };
  }
  return {
    ...base,
    state: "unknown",
    source: "provider",
    checkedAt: record.providerCheckedAt ?? record.avazalSeenAt ?? now,
  };
};
