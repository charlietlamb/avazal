import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type {
  SlackEvidence,
  SlackNativeInput,
  SlackResult,
} from "@avazal/schema/ambient/triggers/native-slack";
import {
  ExternalId,
  SlackChannelId,
  SlackMessageId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import type { Member } from "@avazal/schema/principal";
import { Effect, Layer, Option } from "effect";
import { SlackNative } from "../../src/ports/slack-native";

export const SOURCE_MESSAGE = SlackMessageId.make("1796202000.000001");
export const DELIVERY_MESSAGE = SlackMessageId.make("1796202001.000001");
export const DELIVERY_CHANNEL = SlackChannelId.make("DFAKENATIVE");
export const PINNED_MODEL = "fake-summary-v1";
export const SOURCE_TEXT = "Checkout is returning HTTP 503 for all carts.";
export const SUMMARY_TEXT = "Checkout is unavailable.";

type Send = typeof SlackNative.Service.send;
type SendOutcome = Effect.Effect.Success<ReturnType<Send>>;

const makeSlackFixture = () => ({
  message: Option.none<ChatMessage>(),
  evidence: [] as SlackEvidence[],
  readAllowed: true,
  accessChecks: 0,
  modelAvailable: true,
  enabled: true,
  destination: "approved" as "approved" | "changed" | "dm_off",
  resolvedModel: PINNED_MODEL,
  sendOutcomes: [] as (SendOutcome | "interrupt")[],
  evidenceReads: [] as SlackNativeInput[],
  modelCalls: [] as (readonly SlackEvidence[])[],
  sends: [] as {
    key: AgentRunId;
    destination: Parameters<Send>[1];
    text: string;
  }[],
});

const fixtures = new Map<string, ReturnType<typeof makeSlackFixture>>();

export const installSlackFixture = (owner: Member) => {
  const fixture = makeSlackFixture();
  fixtures.set(owner.organizationId, fixture);
  return fixture;
};

const forOrg = (organizationId: string) => {
  const fixture = fixtures.get(organizationId);
  if (fixture === undefined) {
    throw new Error("Native Slack fixture was not installed");
  }
  return fixture;
};

export const FakeSlackLive = Layer.succeed(SlackNative, {
  enabledFor: (organizationId) =>
    fixtures.get(organizationId)?.enabled !== false,
  modelAvailable: (organizationId) => forOrg(organizationId).modelAvailable,
  destination: (owner) =>
    Effect.sync(() => forOrg(owner.organizationId).destination),
  canRead: (owner) =>
    Effect.sync(() => {
      const fixture = forOrg(owner.organizationId);
      fixture.accessChecks++;
      return fixture.readAllowed;
    }),
  evidence: (owner, input) =>
    Effect.sync(() => {
      const fixture = forOrg(owner.organizationId);
      fixture.evidenceReads.push(input);
      return Option.some(fixture.evidence);
    }),
  decide: (owner, _input, evidence) =>
    Effect.sync(() => {
      const fixture = forOrg(owner.organizationId);
      fixture.modelCalls.push(evidence);
      const [first] = evidence;
      if (first === undefined) {
        throw new Error("Model received no evidence");
      }
      return {
        _tag: "SlackResult",
        text: SUMMARY_TEXT,
        sources: [first.source],
        resolvedModel: fixture.resolvedModel,
      } satisfies SlackResult;
    }),
  send: (owner, destination, key, text) =>
    Effect.suspend(() => {
      const fixture = forOrg(owner.organizationId);
      fixture.sends.push({ key, destination, text });
      const outcome = fixture.sendOutcomes.shift();
      return outcome === "interrupt"
        ? Effect.interrupt
        : Effect.succeed(
            outcome ?? {
              _tag: "Accepted",
              receipt: {
                channelId: DELIVERY_CHANNEL,
                messageId: DELIVERY_MESSAGE,
              },
            }
          );
    }),
});

export const FakeNativeReads = Layer.mock(ChatReads, {
  replies: (owner, conversationId, rootId) =>
    Effect.sync(() =>
      forOrg(owner.organizationId).message.pipe(
        Option.filter(
          (root) => root.conversationId === conversationId && root.id === rootId
        ),
        Option.map((root) => ({ root, replies: [], members: [] }))
      )
    ),
});

export const slackMessage = (
  conversationId: ChatMessage["conversationId"],
  sentAt: Date
): ChatMessage => ({
  conversationId,
  id: SOURCE_MESSAGE,
  sentAt,
  author: { _tag: "Member", memberId: ExternalId.make("UFAKEAUTHOR") },
  kind: "message",
  system: null,
  content: plainRichText(SOURCE_TEXT),
  attachments: [],
  thread: null,
  files: [],
  reactions: [],
  pinned: false,
  editedAt: null,
  restricted: null,
  deletedAt: null,
});
