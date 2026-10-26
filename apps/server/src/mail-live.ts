import { AuthLive, GMAIL_PROVIDER_ID } from "@avazal/auth";
import { ConnectionsLive } from "@avazal/auth/connections";
import {
  BindConnectionsLive,
  ConnectionsSlotLive,
  LateConnectionsLive,
} from "@avazal/auth/late-connections";
import { MemberLifecycleLive } from "@avazal/auth/member-lifecycle";
import { CalendarEventsLive } from "@avazal/calendar/calendar-events";
import { CalendarJobsLive } from "@avazal/calendar/calendar-jobs";
import { CalendarReadsLive } from "@avazal/calendar/calendar-reads";
import { CalendarSyncLive } from "@avazal/calendar/calendar-sync";
import { CalendarsLive } from "@avazal/calendar/calendars";
import { GoogleCalendarLive } from "@avazal/calendar/google-calendar";
import { ChatJobsLive } from "@avazal/chat-sync/chat-jobs";
import { ChatConnectLive } from "@avazal/chat-sync/connect-chat";
import { DeliveryFailuresLive } from "@avazal/deliverability/delivery-failures";
import { DeliveryReportsLive } from "@avazal/deliverability/delivery-reports";
import { PostmasterLive } from "@avazal/deliverability/postmaster";
import { RampHistoriesLive } from "@avazal/deliverability/ramp-histories";
import { RecipientSuppressionsLive } from "@avazal/deliverability/recipient-suppressions";
import { SendGuardLive } from "@avazal/deliverability/send-guard";
import { SendVerdictsLive } from "@avazal/deliverability/send-verdicts";
import { SendingDomainsLive } from "@avazal/deliverability/sending-domains";
import { SendingHealthLive } from "@avazal/deliverability/sending-health";
import { makeGmailProvider } from "@avazal/gmail/gmail-provider";
import { ConnectMailboxLive } from "@avazal/mail/connect-mailbox";
import {
  DisconnectMailboxBinding,
  DisconnectMailboxHandle,
} from "@avazal/mail/disconnect-mailbox";
import { MailAccountsLive } from "@avazal/mail/mail-accounts";
import { MailHintsLive } from "@avazal/mail/mail-hints";
import { MailJobsLive } from "@avazal/mail/mail-jobs";
import { MailStoreLive } from "@avazal/mail/mail-store";
import { MailSyncLive } from "@avazal/mail/mail-sync";
import { MailTokensLive } from "@avazal/mail/mail-tokens";
import { MailboxReconnectsLive } from "@avazal/mail/mailbox-reconnects";
import { NotifyMailboxLive } from "@avazal/mail/notify-mailbox";
import { OutboxRepositoryLive } from "@avazal/mail/outbox-repository";
import { RoutedMailProvider } from "@avazal/mail/routed-mail-provider";
import {
  makeSandboxProvider,
  SANDBOX_PROVIDER_ID,
} from "@avazal/mail/sandbox-provider";
import { ThreadActionsLive } from "@avazal/mail/thread-actions";
import { ThreadBodiesLive } from "@avazal/mail/thread-bodies";
import { Effect, Layer } from "effect";
import { AccountHooksLive } from "./account-hooks-live";
import { ChatProvidersLive } from "./chat-providers-live";
import { DevSandbox } from "./dev/dev-sandbox";
import { MailboxReleasesLive } from "./mailbox-releases-live";
import { MemberAccountsLive } from "./member-accounts-live";

const MailCoreLive = AccountHooksLive.pipe(
  Layer.provideMerge(
    ChatConnectLive.pipe(
      Layer.provide(LateConnectionsLive),
      Layer.provideMerge(Layer.mergeAll(ChatProvidersLive, ChatJobsLive))
    )
  ),
  Layer.provideMerge(ConnectMailboxLive),
  Layer.provideMerge(
    Layer.mergeAll(
      MailAccountsLive,
      MailStoreLive,
      MailJobsLive,
      MailboxReconnectsLive,
      DisconnectMailboxHandle
    )
  )
);

const providers = Effect.gen(function* () {
  const gmail = { [GMAIL_PROVIDER_ID]: yield* makeGmailProvider };
  if (!(yield* DevSandbox).enabled) {
    return gmail;
  }
  return { ...gmail, [SANDBOX_PROVIDER_ID]: yield* makeSandboxProvider };
});

export const MailProviderLive = DisconnectMailboxBinding.pipe(
  Layer.provide(MailboxReleasesLive),
  Layer.provideMerge(RoutedMailProvider(providers)),
  Layer.merge(BindConnectionsLive),
  Layer.provideMerge(MailTokensLive),
  Layer.provideMerge(ConnectionsLive),
  Layer.provideMerge(AuthLive),
  Layer.provideMerge(MemberLifecycleLive),
  Layer.provideMerge(MemberAccountsLive),
  Layer.provideMerge(MailCoreLive),
  Layer.provideMerge(ConnectionsSlotLive)
);

export const SendChecksLive = SendGuardLive.pipe(
  Layer.provideMerge(SendVerdictsLive),
  Layer.provideMerge(RampHistoriesLive),
  Layer.provideMerge(OutboxRepositoryLive),
  Layer.provideMerge(
    Layer.mergeAll(
      SendingDomainsLive,
      DeliveryFailuresLive,
      RecipientSuppressionsLive
    )
  )
);

const DeliverabilityLive = PostmasterLive.pipe(
  Layer.provideMerge(Layer.mergeAll(SendingHealthLive, DeliveryReportsLive))
);

const CalendarLive = Layer.mergeAll(CalendarSyncLive, CalendarReadsLive).pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      GoogleCalendarLive,
      CalendarsLive,
      CalendarEventsLive,
      CalendarJobsLive
    )
  )
);

export const MailLive = Layer.mergeAll(
  ThreadActionsLive,
  ThreadBodiesLive,
  MailSyncLive,
  NotifyMailboxLive,
  MailHintsLive,
  CalendarLive
).pipe(Layer.provideMerge(DeliverabilityLive));
