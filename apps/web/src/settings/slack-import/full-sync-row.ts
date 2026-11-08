import type { SlackImportStatus } from "@avazal/schema/desktop/desktop";
import type { StatusTone } from "@avazal/ui/lib/styles/buttons/badge-styles";

export interface FullSyncRowView {
  readonly action: "turn_on" | "turn_off" | "switch" | null;
  readonly description: string;
  readonly status: { readonly label: string; readonly tone: StatusTone };
}

const ADDS = "Adds past messages, followed threads and saved items.";

export const fullSyncRowView = (
  status: SlackImportStatus | null
): FullSyncRowView => {
  if (status === "ok") {
    return {
      action: "turn_off",
      description: `${ADDS} New messages keep arriving either way.`,
      status: { label: "On", tone: "ok" },
    };
  }
  if (status === "account_mismatch") {
    return {
      action: "switch",
      description:
        "Slack is signed in as someone else. Sign in as the account you connected.",
      status: { label: "Wrong account", tone: "warning" },
    };
  }
  if (status === null) {
    return {
      action: null,
      description: ADDS,
      status: { label: "Checking", tone: "busy" },
    };
  }
  return {
    action: "turn_on",
    description: `${ADDS} You sign in once on Slack's own page.`,
    status: { label: "Off", tone: "neutral" },
  };
};
