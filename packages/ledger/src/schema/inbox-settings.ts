import { Schema } from "effect";
import { NotePicks, Sensitivity } from "../inbox/sensitivity";

export const NOTE_MAX = 280;

const Tuning = {
  sensitivity: Sensitivity,
  note: Schema.Trim.pipe(Schema.maxLength(NOTE_MAX)),
};

export const InboxSettingsInput = Schema.Struct({
  ...Tuning,
  slackDms: Schema.optional(Schema.Boolean),
});
export type InboxSettingsInput = typeof InboxSettingsInput.Type;

export const StoredInboxSettings = Schema.Struct({
  ...Tuning,
  picks: NotePicks,
  slackDms: Schema.Boolean,
});
export type StoredInboxSettings = typeof StoredInboxSettings.Type;

export const InboxSettings = Schema.Struct({
  ...StoredInboxSettings.fields,
  slackConnected: Schema.Boolean,
});
export type InboxSettings = typeof InboxSettings.Type;
