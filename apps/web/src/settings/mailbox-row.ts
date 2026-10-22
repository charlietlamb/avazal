import { grantsOf } from "@avazal/schema/deliverability";
import type { ConnectedMailbox } from "@avazal/schema/mail-settings";
import type { StatusTone } from "@avazal/ui/components/status-pill";
import { type SyncTone, syncStatus } from "@/mail/mailbox-status";

export interface MailboxRowView {
  readonly canDisconnect: boolean;
  readonly canReconnect: boolean;
  readonly description: string;
  readonly status: { readonly label: string; readonly tone: StatusTone };
  readonly title: string;
}

const STATUS: Record<SyncTone | "ok", MailboxRowView["status"]> = {
  ok: { label: "Up to date", tone: "ok" },
  quiet: { label: "Syncing", tone: "busy" },
  progress: { label: "Syncing", tone: "busy" },
  warning: { label: "Watch", tone: "warning" },
  error: { label: "Needs action", tone: "error" },
};

const PROVIDERS: Record<string, string> = {
  gmail: "Gmail",
  sandbox: "Test mailbox",
};

export const mailboxRowView = (mailbox: ConnectedMailbox): MailboxRowView => {
  const sync = syncStatus([mailbox]);
  const provider = PROVIDERS[mailbox.provider] ?? mailbox.provider;
  return {
    title: mailbox.email ?? provider,
    description: sync ? sync.label : provider,
    status: STATUS[sync?.tone ?? "ok"],
    canReconnect:
      mailbox.provider === "gmail" && (sync?.needsReconnect ?? false),
    canDisconnect: mailbox.connection !== null,
  };
};

export const PLACEHOLDER_MAILBOX: ConnectedMailbox = {
  id: "placeholder",
  email: "mailbox@example.com",
  provider: "sandbox",
  status: "Live",
  statusReason: null,
  connection: null,
  grants: grantsOf(null),
};
