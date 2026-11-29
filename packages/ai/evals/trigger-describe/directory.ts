import { HarnessKeys } from "@avazal/agents/repositories/harness-keys";
import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { AgentCredentialId } from "@avazal/schema/agents/runs/ids";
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

const key = (harness: HarnessId, slug: string): CredentialView => ({
  id: Schema.decodeUnknownSync(AgentCredentialId)(`acred_${slug}`),
  harness,
  label: harness,
  principal: "eval",
  hint: `••••${slug.slice(-4)}`,
  shared: false,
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
  ],
  lists: [
    list("F0FEATURES", "Feature requests", "product"),
    list("F0BUGS", "Bug backlog", "triage"),
  ],
  senders: [
    sender("org:acme", "Acme"),
    sender("org:globex", "Globex"),
    sender("member:UDANA", "Dana Reyes"),
    sender("member:UDANA2", "Dana Whitfield"),
    sender("member:UPRIYA", "Priya Nair"),
    sender("team:oncall", "oncall"),
  ],
  keys: [
    key("capy", "capy"),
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
    senders: () => Effect.succeed(EVAL_DIRECTORY.senders),
  })
);

export const EvalKeysLive = Layer.succeed(
  HarnessKeys,
  HarnessKeys.of({
    list: () => Effect.succeed(EVAL_DIRECTORY.keys),
    connect: () => Effect.die("eval keys are read only"),
    mark: () => Effect.die("eval keys are read only"),
    open: () => Effect.die("eval keys are read only"),
    openAll: () => Effect.die("eval keys are read only"),
    remove: () => Effect.die("eval keys are read only"),
    usable: () => Effect.die("eval keys are read only"),
  })
);
