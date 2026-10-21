import type { GrantState } from "@avazal/schema/deliverability";
import type { StatusTone } from "@avazal/ui/components/status-pill";

export const MAILBOX_CAPABILITIES = ["calendar", "contacts"] as const;
export type MailboxCapability = (typeof MAILBOX_CAPABILITIES)[number];

export interface CapabilityRowView {
  readonly action: "Connect" | "Give access" | null;
  readonly description: string;
  readonly status: { readonly label: string; readonly tone: StatusTone } | null;
  readonly title: string;
}

const COPY: Record<MailboxCapability, { title: string; description: string }> =
  {
    calendar: {
      title: "Calendar",
      description: "Suggest meeting times and hold them on your calendar.",
    },
    contacts: {
      title: "Contacts",
      description: "Know who you work with from your Google contacts.",
    },
  };

export const capabilityRowView = (
  capability: MailboxCapability,
  grant: GrantState
): CapabilityRowView => {
  const { title, description } = COPY[capability];
  if (grant === "granted") {
    return {
      title,
      description,
      status: { label: "Connected", tone: "ok" },
      action: null,
    };
  }
  if (grant === "partial") {
    return {
      title,
      description: "Google gave only part of the access. Give access again.",
      status: null,
      action: "Give access",
    };
  }
  return { title, description, status: null, action: "Connect" };
};
