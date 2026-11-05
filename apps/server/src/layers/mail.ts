import { DraftVerdictsLive } from "@avazal/ai/draft-verdicts";
import { ThreadViewLive } from "@avazal/ai/thread-view";
import { AuthLive, GMAIL_PROVIDER_ID } from "@avazal/auth";
import { ConnectionsLive } from "@avazal/auth/connections";
import {
  BindConnectionsLive,
  LateConnectionsLive,
} from "@avazal/auth/late-connections";
import { MemberLifecycleLive } from "@avazal/auth/member-lifecycle";
import { ChatJobsLive } from "@avazal/chat-sync/chat-jobs";
import { ChatConnectLive } from "@avazal/chat-sync/connect-chat";
import { makeGmailProvider } from "@avazal/gmail/gmail-provider";
import { ConnectMailboxLive } from "@avazal/mail/connect-mailbox";
import { DisconnectMailboxLive } from "@avazal/mail/disconnect-mailbox";
import { MailAccountsLive } from "@avazal/mail/mail-accounts";
import { MailHintsLive } from "@avazal/mail/mail-hints";
import { MailJobsLive } from "@avazal/mail/mail-jobs";
import { MailStoreLive } from "@avazal/mail/mail-store";
import { MailSyncLive } from "@avazal/mail/mail-sync";
import { MailTokensLive } from "@avazal/mail/mail-tokens";
import { MailboxReconnectsLive } from "@avazal/mail/mailbox-reconnects";
import { NotifyMailboxLive } from "@avazal/mail/notify-mailbox";
import { RoutedMailProvider } from "@avazal/mail/routed-mail-provider";
import {
  makeSandboxProvider,
  SANDBOX_PROVIDER_ID,
} from "@avazal/mail/sandbox-provider";
import { ThreadActionsLive } from "@avazal/mail/thread-actions";
import { ThreadBodiesLive } from "@avazal/mail/thread-bodies";
import { Effect, Layer } from "effect";
import { AccountHooksLive } from "../adapters/account-hooks";
import { MailboxReleasesLive } from "../adapters/mailbox-releases";
import { MemberAccountsLive } from "../adapters/member-accounts";
import { DevSandbox } from "../dev/dev-sandbox";
import { CalendarLive } from "./calendar";
import { ChatProvidersLive } from "./chat-providers";
import { DeliverabilityLive } from "./deliverability";

const providers = Effect.gen(function* () {
  const gmail = { [GMAIL_PROVIDER_ID]: yield* makeGmailProvider };
  if (!(yield* DevSandbox).enabled) {
    return gmail;
  }
  return { ...gmail, [SANDBOX_PROVIDER_ID]: yield* makeSandboxProvider };
});

const MailCoreLive = AccountHooksLive.pipe(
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
  DraftVerdictsLive,
  ThreadViewLive.pipe(Layer.provideMerge(ThreadBodiesLive)),
  MailSyncLive,
  NotifyMailboxLive,
  MailHintsLive,
  CalendarLive
).pipe(Layer.provideMerge(DeliverabilityLive));
