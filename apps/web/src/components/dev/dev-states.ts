export const FIXTURE_STATES = [
  "default",
  "no-labels",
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

export const LABEL_SETTINGS_STATES = [
  "default",
  "empty",
  "editing",
  "limit",
  "loading",
  "error",
] as const;
export type LabelSettingsState = (typeof LABEL_SETTINGS_STATES)[number];

export const AGENTS_STATES = [
  "needs-you",
  "streaming",
  "empty",
  "done",
] as const;
export type AgentsState = (typeof AGENTS_STATES)[number];

export const SENDING_HEALTH_STATES = [
  "design",
  "verifying",
  "healthy",
  "held",
  "loading",
  "empty",
] as const;
export type SendingHealthState = (typeof SENDING_HEALTH_STATES)[number];
