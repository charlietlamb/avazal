import { ThreadViewLive } from "@avazal/ai/services/thread-view";
import { AuthLive, GMAIL_PROVIDER_ID } from "@avazal/auth";
import { ConnectionsLive } from "@avazal/auth/connections/connections";
import {
  BindConnectionsLive,
  LateConnectionsLive,
} from "@avazal/auth/connections/late-connections";
import { MemberLifecycleLive } from "@avazal/auth/membership/member-lifecycle";
import { ChatJobsLive } from "@avazal/chat-sync/services/chat-jobs";
import { ChatConnectLive } from "@avazal/chat-sync/services/connections/connect-chat";
import { makeGmailProvider } from "@avazal/gmail/gmail-provider";
import { MailAccountsLive } from "@avazal/mail/repositories/accounts/mail-accounts";
import { MailStoreLive } from "@avazal/mail/repositories/mail-store";
import { MailJobsLive } from "@avazal/mail/services/mail-jobs";
import { ConnectMailboxLive } from "@avazal/mail/services/mailboxes/connect-mailbox";
import { DisconnectMailboxLive } from "@avazal/mail/services/mailboxes/disconnect-mailbox";
import { MailTokensLive } from "@avazal/mail/services/mailboxes/mail-tokens";
import { MailboxReconnectsLive } from "@avazal/mail/services/mailboxes/mailbox-reconnects";
import { RoutedMailProvider } from "@avazal/mail/services/providers/routed-mail-provider";
import { SANDBOX_PROVIDER_ID } from "@avazal/mail/services/providers/sandbox-provider";
import { NotifyMailboxLive } from "@avazal/mail/services/sync/notify-mailbox";
import { MailSyncLive } from "@avazal/mail/services/sync/sync-mailbox";
import { MailHintsLive } from "@avazal/mail/services/threads/mail-hints";
import { ThreadActionsLive } from "@avazal/mail/services/threads/thread-actions";
import { ThreadBodiesLive } from "@avazal/mail/services/threads/thread-bodies";
import { Effect, Layer } from "effect";
import { AccountHooksLive } from "../adapters/account-hooks";
import { MailboxReleasesLive } from "../adapters/mailbox-releases";
import { MemberAccountsLive } from "../adapters/member-accounts";
import { DemoInboxLive } from "../dev/demo/demo-inbox";
import { makeDemoSandboxProvider } from "../dev/demo/demo-mail-provider";
import { DevSandbox } from "../dev/dev-sandbox";
import { WorkspaceFeaturesLive } from "../workspace-features/workspace-features";
import { CalendarLive } from "./calendar";
import { ChatProvidersLive } from "./chat-providers";

const providers = Effect.gen(function* () {
  const gmail = { [GMAIL_PROVIDER_ID]: yield* makeGmailProvider };
  if (!(yield* DevSandbox).enabled) {
    return gmail;
  }
  return { ...gmail, [SANDBOX_PROVIDER_ID]: yield* makeDemoSandboxProvider };
});

const MailCoreLive = AccountHooksLive.pipe(
  Layer.provide(WorkspaceFeaturesLive),
  Layer.provideMerge(
    ChatConnectLive.pipe(
      Layer.provideMerge(Layer.mergeAll(ChatProvidersLive, ChatJobsLive))
    )
  ),
  Layer.provideMerge(ConnectMailboxLive),
  Layer.provideMerge(
    DisconnectMailboxLive.pipe(Layer.provide(MailboxReleasesLive))
  ),
  Layer.provideMerge(RoutedMailProvider(providers)),
  Layer.provideMerge(DemoInboxLive),
  Layer.provideMerge(MailTokensLive),
  Layer.provideMerge(
    Layer.mergeAll(
      MailAccountsLive,
      MailStoreLive,
      MailJobsLive,
      MailboxReconnectsLive,
      LateConnectionsLive
    )
  )
);

export const MailProviderLive = BindConnectionsLive.pipe(
  Layer.provide(ConnectionsLive),
  Layer.provideMerge(AuthLive),
  Layer.provideMerge(MemberLifecycleLive),
  Layer.provideMerge(MemberAccountsLive),
  Layer.provideMerge(MailCoreLive)
);

export const MailLive = Layer.mergeAll(
  ThreadActionsLive,
  ThreadViewLive.pipe(Layer.provideMerge(ThreadBodiesLive)),
  MailSyncLive,
  NotifyMailboxLive,
  MailHintsLive,
  CalendarLive
);
