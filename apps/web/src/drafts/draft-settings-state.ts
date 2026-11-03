import type { AiSettings } from "@avazal/schema/mail-ai";

export interface DraftSettingsActions {
  readonly update: (settings: AiSettings) => Promise<AiSettings>;
}
