import type { GrantState } from "@avazal/schema/providers/capability";
import type { StatusTone } from "@avazal/ui/lib/styles/buttons/badge-styles";

export const MAILBOX_CAPABILITIES = ["calendar"] as const;
export type MailboxCapability = (typeof MAILBOX_CAPABILITIES)[number];

export interface CapabilityRowView {
  readonly action: "Connect" | "Give access" | null;
  readonly description: string | null;
  readonly status: { readonly label: string; readonly tone: StatusTone } | null;
  readonly title: string;
}

const TITLES: Record<MailboxCapability, string> = { calendar: "Calendar" };

export const capabilityRowView = (
  capability: MailboxCapability,
  grant: GrantState
): CapabilityRowView => {
  const title = TITLES[capability];
  if (grant === "granted") {
    return {
      title,
      description: null,
      status: { label: "Connected", tone: "ok" },
      action: null,
    };
  }
  if (grant === "partial") {
    return {
      title,
      description: "Partly connected",
      status: null,
      action: "Give access",
    };
  }
  return { title, description: null, status: null, action: "Connect" };
};
