import { MailAccountStatusTag } from "@avazal/schema/mail/events";
import { ConnectedMailbox } from "@avazal/schema/mail/settings";
import { grantsOf } from "@avazal/schema/providers/capability";
import type { StatusTone } from "@avazal/ui/lib/styles/buttons/badge-styles";
import { Schema } from "effect";
import { type SyncTone, syncStatus } from "@/mail/data/mailbox-status";

export interface MailboxRowView {
  readonly canDisconnect: boolean;
  readonly canReconnect: boolean;
  readonly canReimport: boolean;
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

const isReimportable = Schema.is(
  MailAccountStatusTag.pipe(
    Schema.pickLiteral("Live", "Backfilling", "Degraded")
  )
);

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
    canReimport: isReimportable(mailbox.status),
  };
};

export const PLACEHOLDER_MAILBOX: ConnectedMailbox = {
  id: ConnectedMailbox.fields.id.make("placeholder"),
  email: "mailbox@example.com",
  provider: "sandbox",
  status: "Live",
  statusReason: null,
  connection: null,
  grants: grantsOf(null),
};
