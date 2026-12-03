import type { SlackImportStatus } from "@avazal/schema/desktop/desktop";
import type { StatusTone } from "@avazal/ui/lib/styles/buttons/badge-styles";

export interface FullSyncRowView {
  readonly action: "turn_on" | "turn_off" | "switch" | null;
  readonly status: { readonly label: string; readonly tone: StatusTone };
}

export const fullSyncRowView = (
  status: SlackImportStatus | null
): FullSyncRowView => {
  if (status === "ok") {
    return {
      action: "turn_off",
      status: { label: "On", tone: "ok" },
    };
  }
  if (status === "account_mismatch") {
    return {
      action: "switch",
      status: { label: "Wrong account", tone: "warning" },
    };
  }
  if (status === null) {
    return {
      action: null,
      status: { label: "Checking", tone: "busy" },
    };
  }
  return {
    action: "turn_on",
    status: { label: "Off", tone: "neutral" },
  };
};
