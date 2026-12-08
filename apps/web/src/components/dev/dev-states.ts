export const FIXTURE_STATES = [
  "default",
  "empty",
  "disconnected",
  "importing",
  "sorting",
  "reconnect",
  "loading",
  "error",
  "thread-loading",
  "thread-error",
  "thread-missing",
  "draft-writing",
  "draft-slow",
  "draft-gaps",
  "draft-stale",
  "draft-failed",
  "send-pending",
  "send-scheduled",
  "send-failed",
  "thread-long",
  "thread-newsletter",
  "thread-attachments",
  "thread-crowded",
  "compose-edge",
  "send-as",
  "stress",
  "corpus",
  "design",
  "design-empty",
  "design-loading",
  "design-thread-loading",
  "design-thread-error",
] as const;
export type FixtureState = (typeof FIXTURE_STATES)[number];

export const DRAFT_SETTINGS_STATES = [
  "off",
  "on",
  "loading",
  "error",
  "save-error",
] as const;
export type DraftSettingsFixture = (typeof DRAFT_SETTINGS_STATES)[number];

export const AGENTS_STATES = [
  "needs-you",
  "streaming",
  "review",
  "failed",
  "new-run",
  "empty",
  "loading",
  "done",
  "mac-offline",
  "browser-fallback",
] as const;
export type AgentsState = (typeof AGENTS_STATES)[number];

export const AMBIENT_STATES = ["live", "sample", "empty"] as const;
export type AmbientState = (typeof AMBIENT_STATES)[number];

export const CONSENT_STATES = [
  "default",
  "workspaces",
  "sign-in",
  "loading",
  "expired",
  "no-workspace",
  "allowed",
  "denied",
] as const;
export type ConsentState = (typeof CONSENT_STATES)[number];

export const SHARE_STATES = ["owner", "failing", "viewer"] as const;
export type ShareFixture = (typeof SHARE_STATES)[number];

export const searchStrings = <const Key extends string>(
  search: Readonly<Partial<Record<Key, unknown>>>,
  keys: readonly Key[]
): Partial<Record<Key, string>> => {
  const strings: Partial<Record<Key, string>> = {};
  for (const key of keys) {
    const value = search[key];
    if (typeof value === "string") {
      strings[key] = value;
    }
  }
  return strings;
};
