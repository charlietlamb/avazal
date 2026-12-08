import { AuthLive } from "@avazal/auth";
import { ConnectionsLive } from "@avazal/auth/connections/connections";
import {
  BindConnectionsLive,
  LateConnectionsLive,
} from "@avazal/auth/connections/late-connections";
import { MemberLifecycleLive } from "@avazal/auth/membership/member-lifecycle";
import { ChatConnectLive } from "@avazal/chat-sync/services/connections/connect-chat";
import { ScheduledChatJobsLive } from "@avazal/chat-sync/services/reply-schedule";
import { Layer } from "effect";
import { AccountHooksLive } from "../adapters/account-hooks";
import { MemberAccountsLive } from "../adapters/member-accounts";
import { ChatProvidersLive } from "./chat-providers";
import { MailAccountsServicesLive } from "./mail";

const SlackConnectionsLive = ChatConnectLive.pipe(
  Layer.provideMerge(ScheduledChatJobsLive),
  Layer.provideMerge(ChatProvidersLive)
);

export const AccountConnectionsLive = BindConnectionsLive.pipe(
  Layer.provide(ConnectionsLive),
  Layer.provideMerge(AuthLive),
  Layer.provideMerge(MemberLifecycleLive),
  Layer.provideMerge(MemberAccountsLive),
  Layer.provide(AccountHooksLive),
  Layer.provideMerge(
    Layer.mergeAll(SlackConnectionsLive, MailAccountsServicesLive)
  ),
  Layer.provideMerge(LateConnectionsLive)
);
