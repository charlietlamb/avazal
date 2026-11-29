import type { PauseReason } from "./trigger";

export const PAUSE_LABEL: Readonly<Record<PauseReason, string>> = {
  daily_limit: "Until midnight",
  key_broken: "Key revoked",
  no_credits: "No credits",
};
