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
] as const;
export type AgentsState = (typeof AGENTS_STATES)[number];

export const AMBIENT_STATES = ["live", "sample", "empty"] as const;
export type AmbientState = (typeof AMBIENT_STATES)[number];

export const SHARE_STATES = ["owner", "failing", "viewer"] as const;
export type ShareFixture = (typeof SHARE_STATES)[number];
