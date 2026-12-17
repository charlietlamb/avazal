import type { Duration, Effect } from "effect";
import type { ChaosStats, FakeChaos } from "./chaos/chaos";
import type { ScopeRequest } from "./consent";
import type { FakeRequestLog } from "./harness";
import type { Envelope, FakeDelivery } from "./http/events";
import type { FakeInteractionDelivery } from "./http/interactions";
import type { SocketRetry } from "./http/socket";
import type { FakeCdnFaults } from "./messages/cdn-faults";
import type { FakeMediaInput, FakeShareInput } from "./messages/media";
import type { FakeEvent, FakePostInput } from "./messages/messages";
import type { FakeReactionInput } from "./messages/reactions";
import type { FakeUserInput } from "./messages/render";
import type { FakeModal, FakeUnfurl } from "./views/views-state";
import type { FakeAgentInput, FakeAppMention } from "./workspace/agents";
import type {
  FakeGeneratedWorkspace,
  FakeWorkspaceInput,
} from "./workspace/generate";
import type { FakeConversationInput } from "./workspace/setup";
import type { FakeSurfaceOperations } from "./workspace/surfaces";
import type {
  FakeConversation,
  FakeConversationKind,
  FakeFile,
  FakePresence,
  FakeScheduled,
  FakeUsergroup,
  JsonObject,
  SlackMessageJson,
  SlackUserJson,
} from "./workspace/workspace-state";

export const MARKED = {
  public_channel: "channel_marked",
  private_channel: "group_marked",
  im: "im_marked",
  mpim: "mpim_marked",
} as const satisfies Record<FakeConversationKind, string>;

interface FakeReadMark {
  readonly channel: string;
  readonly ts: string;
  readonly type: (typeof MARKED)[FakeConversationKind];
}

export interface FakePosted {
  readonly channel: string;
  readonly delivery?: FakeDelivery;
  readonly envelope: Envelope;
  readonly message: SlackMessageJson;
  readonly ts: string;
}

interface Membership {
  readonly channel: string;
  readonly user: string;
}

interface Sharing {
  readonly channel: string;
  readonly team: string;
}

export interface SlackFakeOperations {
  readonly acks: () => Effect.Effect<readonly string[]>;
  readonly addAgent: (input: FakeAgentInput) => Effect.Effect<void>;
  readonly addConversation: (
    input: FakeConversationInput
  ) => Effect.Effect<string>;
  readonly addUser: (input: FakeUserInput) => Effect.Effect<SlackUserJson>;
  readonly addUsergroup: (input: FakeUsergroup) => Effect.Effect<void>;
  readonly appMentions: () => Effect.Effect<readonly FakeAppMention[]>;
  readonly chaos: () => Effect.Effect<{
    readonly config: FakeChaos;
    readonly stats: ChaosStats;
  }>;
  readonly clearFaults: () => Effect.Effect<void>;
  readonly consentAs: (userId: string) => Effect.Effect<void>;
  readonly conversation: (
    id: string
  ) => Effect.Effect<FakeConversation | undefined>;
  readonly deliver: (
    envelope: Envelope,
    retry?: SocketRetry
  ) => Effect.Effect<FakeDelivery>;
  readonly deliverInteraction: (
    payload: JsonObject
  ) => Effect.Effect<FakeInteractionDelivery>;
  readonly deliverInteractionsTo: (
    url: string,
    signingSecret: string
  ) => Effect.Effect<void>;
  readonly deliverTo: (
    webhookUrl: string,
    signingSecret: string
  ) => Effect.Effect<void>;
  readonly disconnectSocket: () => Effect.Effect<void>;
  readonly edit: (input: {
    readonly channel: string;
    readonly text: string;
    readonly ts: string;
  }) => Effect.Effect<Envelope>;
  readonly emitted: () => Effect.Effect<readonly Envelope[]>;
  readonly expireFileUrls: (id: string) => Effect.Effect<void>;
  readonly failNext: (method: string, status: number) => Effect.Effect<void>;
  readonly file: (id: string) => Effect.Effect<FakeFile | undefined>;
  readonly generateWorkspace: (
    input?: FakeWorkspaceInput
  ) => Effect.Effect<FakeGeneratedWorkspace>;
  readonly grantBotToken: (
    appId: string,
    botUserId: string,
    scopes?: readonly string[]
  ) => Effect.Effect<string>;
  readonly grantToken: (
    userId: string,
    scopes?: readonly string[]
  ) => Effect.Effect<string>;
  readonly join: (input: Membership) => Effect.Effect<Envelope>;
  readonly leave: (input: Membership) => Effect.Effect<Envelope>;
  readonly markRead: (
    channel: string,
    userId: string,
    ts: string
  ) => Effect.Effect<FakeReadMark>;
  readonly message: (
    channel: string,
    ts: string
  ) => Effect.Effect<SlackMessageJson | undefined>;
  readonly pace: (
    method: string,
    interval: Duration.DurationInput | null
  ) => Effect.Effect<void>;
  readonly post: (input: FakePostInput) => Effect.Effect<FakePosted>;
  readonly presence: (userId: string) => Effect.Effect<FakePresence>;
  readonly pushEvent: (
    event: FakeEvent["event"],
    userIds?: readonly string[]
  ) => Effect.Effect<{
    readonly delivery: FakeDelivery;
    readonly envelope: Envelope;
  }>;
  readonly rateLimit: (
    method: string,
    retryAfter: Duration.DurationInput,
    options?: { readonly calls?: number }
  ) => Effect.Effect<void>;
  readonly react: (input: FakeReactionInput) => Effect.Effect<Envelope>;
  readonly refuseConsent: () => Effect.Effect<void>;
  readonly refuseNext: (method: string, error: string) => Effect.Effect<void>;
  readonly remove: (channel: string, ts: string) => Effect.Effect<Envelope>;
  readonly reply: (
    input: FakePostInput & { readonly threadTs: string }
  ) => Effect.Effect<FakePosted>;
  readonly requests: () => Effect.Effect<readonly FakeRequestLog[]>;
  readonly revoke: (userId: string) => Effect.Effect<Envelope>;
  readonly scheduled: () => Effect.Effect<readonly FakeScheduled[]>;
  readonly scopeRequests: () => Effect.Effect<readonly ScopeRequest[]>;
  readonly selfLeave: (input: Membership) => Effect.Effect<Envelope>;
  readonly setAutoEvents: (on: boolean) => Effect.Effect<void>;
  readonly setCdnFaults: (faults: FakeCdnFaults) => Effect.Effect<void>;
  readonly setChaos: (chaos: FakeChaos) => Effect.Effect<void>;
  readonly setFileLatency: (
    latency: Duration.DurationInput
  ) => Effect.Effect<void>;
  readonly setLastRead: (
    channel: string,
    userId: string,
    ts: string
  ) => Effect.Effect<void>;
  readonly setLatency: (latency: Duration.DurationInput) => Effect.Effect<void>;
  readonly share: (input: Sharing) => Effect.Effect<Envelope>;
  readonly shareFile: (
    origin: string,
    input: FakeShareInput
  ) => Effect.Effect<FakePosted>;
  readonly shareMedia: (
    origin: string,
    input: FakeMediaInput
  ) => Effect.Effect<FakePosted & { readonly fileId: string }>;
  readonly surfaces: FakeSurfaceOperations;
  readonly throttleHistory: (on: boolean) => Effect.Effect<void>;
  readonly unreact: (input: FakeReactionInput) => Effect.Effect<Envelope>;
  readonly unshare: (input: Sharing) => Effect.Effect<Envelope>;
  readonly user: (id: string) => Effect.Effect<SlackUserJson | undefined>;
  readonly views: {
    readonly home: (userId: string) => Effect.Effect<JsonObject | undefined>;
    readonly modals: () => Effect.Effect<readonly FakeModal[]>;
    readonly unfurls: () => Effect.Effect<readonly FakeUnfurl[]>;
  };
}
