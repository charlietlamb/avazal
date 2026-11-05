import type { AiSettings } from "@avazal/schema/mail-ai";

export type AiSettingsPatch = Partial<AiSettings>;

export interface DraftSettingsActions {
  readonly update: (patch: AiSettingsPatch) => Promise<AiSettings>;
}

export const AI_SETTINGS_SCOPE = { id: "settings-ai" } as const;
