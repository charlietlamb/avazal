import type { DocumentOperationState } from "@avazal/schema/documents";

export const PUBLISH_LEASE_MS = 60_000;
export const activeStates: readonly DocumentOperationState[] = [
  "applying",
  "unknown",
];
export const resumableStates: readonly DocumentOperationState[] = [
  "queued",
  ...activeStates,
];
