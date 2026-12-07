import { Schema } from "effect";
import { NotePicks, Sensitivity } from "../inbox/sensitivity";

export const NOTE_MAX = 280;

export const InboxSettingsInput = Schema.Struct({
  sensitivity: Sensitivity,
  note: Schema.Trim.pipe(Schema.maxLength(NOTE_MAX)),
});
export type InboxSettingsInput = typeof InboxSettingsInput.Type;

export const InboxSettings = Schema.Struct({
  ...InboxSettingsInput.fields,
  picks: NotePicks,
});
export type InboxSettings = typeof InboxSettings.Type;
