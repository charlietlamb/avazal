import type { AiSettings } from "@avazal/schema/mail-ai";
import type { DraftSettingsFixture } from "@/components/dev/dev-states";
import { settle } from "@/components/dev/settle";
import type { DraftSettingsActions } from "@/drafts/draft-settings-state";

const ON: AiSettings = {
  draftsEnabled: true,
  instructions:
    "Short and warm. First names only. Sign off with just my name. Never promise a date or a price without checking with me first.",
};

const OFF: AiSettings = { draftsEnabled: false, instructions: "" };

export const initialDraftSettings = (state: DraftSettingsFixture) =>
  state === "on" || state === "save-error" ? ON : OFF;

export const fixtureDraftSettingsActions = (
  state: DraftSettingsFixture,
  settings: AiSettings,
  save: (settings: AiSettings) => void
): DraftSettingsActions => ({
  update: (patch) => {
    if (state === "save-error") {
      return Promise.reject(new Error("Save failed"));
    }
    const saved = { ...settings, ...patch };
    save(saved);
    return settle(saved);
  },
});
