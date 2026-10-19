import type { ConnectedMailbox } from "@avazal/schema/mail-settings";
import { type SyncTone, syncStatus } from "@/mail/mailbox-status";

export type MailboxTone = "ok" | "busy" | "warning" | "error";

export interface MailboxRowView {
  readonly canDisconnect: boolean;
  readonly canReconnect: boolean;
  readonly description: string;
  readonly title: string;
  readonly tone: MailboxTone;
}

const TONES: Record<SyncTone, MailboxTone> = {
  quiet: "busy",
  progress: "busy",
  warning: "warning",
  error: "error",
};

const PROVIDERS: Record<string, string> = {
  gmail: "Gmail",
  sandbox: "Test mailbox",
};

export const mailboxRowView = (mailbox: ConnectedMailbox): MailboxRowView => {
  const status = syncStatus([mailbox]);
  const provider = PROVIDERS[mailbox.provider] ?? mailbox.provider;
  return {
    title: mailbox.email ?? provider,
    description: status ? status.label : `${provider} · Up to date`,
    tone: status ? TONES[status.tone] : "ok",
    canReconnect:
      mailbox.provider === "gmail" && (status?.needsReconnect ?? false),
    canDisconnect: mailbox.connection !== null,
  };
};
