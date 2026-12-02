import { Connections } from "@avazal/agents/repositories/connections";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import { Member } from "@avazal/schema/principal";
import { Effect, Layer, Schema } from "effect";
import type {
  Directory,
  NamedChannel,
  NamedList,
  NamedSender,
} from "../../src/domain/triggers/directory";
import { TriggerLookups } from "../../src/services/triggers/trigger-lookups";

export const EVAL_MEMBER = Schema.decodeUnknownSync(Member)({
  _tag: "Member",
  userId: "u_eval",
  organizationId: "o_eval",
  memberId: "m_eval",
  role: "member",
});

const channel = (slug: string, shared = false): NamedChannel => ({
  id: toConversationId(`chcv_${slug}`),
  name: slug,
  shared,
});

const list = (slug: string, name: string, home: string): NamedList => ({
  id: toExternalId(slug),
  name,
  conversationId: toConversationId(`chcv_${home}`),
});

const key = (harness: HarnessId, slug: string, shared = false): Connection => ({
  id: Schema.decodeUnknownSync(AgentConnectionId)(`acred_${slug}`),
  harness,
  label: harness,
  principal: "eval",
  provider: HARNESS_INFO[harness].provider,
  access: { _tag: "Key", hint: `••••${slug.slice(-4)}` },
  shared,
  mine: true,
  status: "ok",
  targets: [],
  createdAt: new Date(0),
});

const sender = (id: string, name: string): NamedSender => ({ id, name });

export const EVAL_DIRECTORY: Directory = {
  channels: [
    channel("support", true),
    channel("eng"),
    channel("triage"),
    channel("general"),
    channel("dev"),
    channel("product"),
    channel("billing-eu"),
    channel("billing-us"),
    channel("shipped"),
  ],
  lists: [
    list("F0FEATURES", "Feature requests", "product"),
    list("F0BUGS", "Bug backlog", "triage"),
    list("F0TODOS", "Todos", "general"),
    list("F0LAUNCH", "Launch checklist", "general"),
  ],
  me: ["member:UCHARLIE"],
  senders: [
    sender("member:UCHARLIE", "Charlie Lamb"),
    sender("org:acme", "Acme"),
    sender("org:globex", "Globex"),
    sender("member:UDANA", "Dana Reyes"),
    sender("member:UDANA2", "Dana Whitfield"),
    sender("member:UPRIYA", "Priya Nair"),
    sender("member:UMAYA", "Maya Lopez"),
    sender("team:oncall", "oncall"),
  ],
  keys: [
    key("capy", "capy", true),
    key("claude", "claude"),
    key("codex", "codex_one"),
    key("codex", "codex_two"),
  ],
};

export const EvalLookupsLive = Layer.succeed(
  TriggerLookups,
  TriggerLookups.of({
    channels: () => Effect.succeed(EVAL_DIRECTORY.channels),
    lists: () => Effect.succeed(EVAL_DIRECTORY.lists),
    me: () => Effect.succeed(EVAL_DIRECTORY.me),
    senders: () => Effect.succeed(EVAL_DIRECTORY.senders),
  })
);

export const EvalKeysLive = Layer.succeed(
  Connections,
  Connections.of({
    list: () => Effect.succeed(EVAL_DIRECTORY.keys),
    connect: () => Effect.die("eval keys are read only"),
    mark: () => Effect.die("eval keys are read only"),
    open: () => Effect.die("eval keys are read only"),
    openAll: () => Effect.die("eval keys are read only"),
    remove: () => Effect.die("eval keys are read only"),
    resolve: () => Effect.die("eval keys are read only"),
    authorize: () => Effect.die("eval keys are read only"),
  })
);
