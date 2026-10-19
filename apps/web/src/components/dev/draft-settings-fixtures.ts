import type { AiSettings } from "@avazal/schema/mail-ai";
import type {
  DraftSettingsActions,
  DraftSettingsState,
} from "@/drafts/draft-settings-state";

export const DRAFT_SETTINGS_STATES = [
  "off",
  "on",
  "loading",
  "error",
  "save-error",
] as const;
export type DraftSettingsFixture = (typeof DRAFT_SETTINGS_STATES)[number];

const ON: AiSettings = {
  draftsEnabled: true,
  instructions:
    "Short and warm. First names only. Sign off with just my name. Never promise a date or a price without checking with me first.",
};

const OFF: AiSettings = { draftsEnabled: false, instructions: "" };

export const initialDraftSettings = (state: DraftSettingsFixture) =>
  state === "on" || state === "save-error" ? ON : OFF;

export const fixtureDraftSettingsState = (
  state: DraftSettingsFixture,
  settings: AiSettings
): DraftSettingsState => {
  if (state === "loading") {
    return { status: state };
  }
  if (state === "error") {
    return { status: state, error: new TypeError("Failed to fetch") };
  }
  return { status: "ready", settings };
};

const settle = <Value>(value: Value) =>
  new Promise<Value>((resolve) => setTimeout(() => resolve(value), 400));

export const fixtureDraftSettingsActions = (
  state: DraftSettingsFixture,
  save: (settings: AiSettings) => void
): DraftSettingsActions => ({
  retry: () => undefined,
  update: (settings) => {
    if (state === "save-error") {
      return Promise.reject(new Error("Save failed"));
    }
    save(settings);
    return settle(settings);
  },
});
