import { AuthLive } from "@avazal/auth";
import { ConnectionsLive } from "@avazal/auth/connections";
import { SecretBoxLive } from "@avazal/auth/secret-box";
import { GmailProviderLive } from "@avazal/gmail/gmail-provider";
import { ArchiveThreadLive } from "@avazal/mail/archive-thread";
import {
  AccountHooksLive,
  ConnectMailboxLive,
} from "@avazal/mail/connect-mailbox";
import { MailAccountsLive } from "@avazal/mail/mail-accounts";
import { MailHintsLive } from "@avazal/mail/mail-hints";
import { MailJobsLive } from "@avazal/mail/mail-jobs";
import { MailStoreLive } from "@avazal/mail/mail-store";
import { MailSyncLive } from "@avazal/mail/mail-sync";
import { MailTokensLive } from "@avazal/mail/mail-tokens";
import { NotifyMailboxLive } from "@avazal/mail/notify-mailbox";
import { Layer } from "effect";

const MailCoreLive = AccountHooksLive.pipe(
  Layer.provideMerge(ConnectMailboxLive),
  Layer.provideMerge(
    Layer.mergeAll(MailAccountsLive, MailStoreLive, MailJobsLive)
  )
);

export const MailProviderLive = GmailProviderLive.pipe(
  Layer.provideMerge(MailTokensLive),
  Layer.provideMerge(Layer.mergeAll(ConnectionsLive, SecretBoxLive)),
  Layer.provideMerge(AuthLive),
  Layer.provideMerge(MailCoreLive)
);

export const MailLive = Layer.mergeAll(
  ArchiveThreadLive,
  MailSyncLive,
  NotifyMailboxLive,
  MailHintsLive
);
