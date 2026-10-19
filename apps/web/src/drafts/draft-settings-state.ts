import type { AiSettings } from "@avazal/schema/mail-ai";

export const INSTRUCTIONS_MAX = 2000;

export type DraftSettingsState =
  | { readonly status: "loading" }
  | { readonly status: "error"; readonly error: unknown }
  | { readonly status: "ready"; readonly settings: AiSettings };

export interface DraftSettingsActions {
  readonly retry: () => void;
  readonly update: (settings: AiSettings) => Promise<AiSettings>;
}
