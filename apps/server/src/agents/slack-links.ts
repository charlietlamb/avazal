import {
  type AgentSaid,
  RunLinks,
  type SlackLink,
  type ThreadAgent,
} from "@avazal/agents/services/run-links";
import { agentRequests } from "@avazal/chat-sync/repositories/agent-requests";
import {
  AppReplies,
  type HeardMessage,
} from "@avazal/chat-sync/services/surfaces/app-replies";
import {
  type VendorSession,
  vendorSessionIn,
} from "@avazal/schema/agents/runs/vendor-reply";
import { ExternalId } from "@avazal/schema/chat/ids";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { Effect, Layer, Option } from "effect";

const threadAgentOf = (reply: HeardMessage): ThreadAgent | null => {
  const { author, thread } = reply.message;
  return thread === null || author._tag !== "App" || author.memberId === null
    ? null
    : {
        organizationId: reply.organizationId,
        conversationId: reply.conversationId,
        threadRootId: thread.rootId,
        memberId: author.memberId,
      };
};

const saidIn = ({ message }: HeardMessage): AgentSaid => ({
  messageId: message.id,
  text: plainText(message.content).trim(),
  at: message.editedAt ?? message.sentAt,
});

export const SlackLinksLive = Layer.effect(
  AppReplies,
  Effect.gen(function* () {
    const { mentionOf, placeOf, requesterOf } = yield* agentRequests;
    const links = yield* RunLinks;

    const linkOf = (
      reply: HeardMessage,
      agent: ThreadAgent,
      session: VendorSession
    ) =>
      Effect.gen(function* () {
        const mention = yield* mentionOf(
          reply,
          agent.threadRootId,
          agent.memberId
        );
        if (Option.isNone(mention)) {
          return Option.none();
        }
        const asked = mention.value;
        const requester = yield* requesterOf(
          reply,
          asked.authorExternalId ?? ""
        );
        if (Option.isNone(requester)) {
          return Option.none();
        }
        const { name, userId } = requester.value;
        const place = yield* placeOf(reply);
        const link: SlackLink = {
          by: name,
          harness: session.harness,
          sessionId: session.sessionId,
          url: session.url,
          prompt: plainText(asked.content).trim() || "Slack request",
          source: {
            _tag: "ChatThread",
            conversationId: reply.conversationId,
            threadRootId: ExternalId.make(agent.threadRootId),
            messageId: ExternalId.make(asked.externalId),
            agentMemberId: ExternalId.make(agent.memberId),
            label: `${place} · ${name}'s thread`,
          },
        };
        return Option.some({
          holder: { organizationId: reply.organizationId, userId },
          link,
        });
      });

    const seen = (reply: HeardMessage) =>
      Effect.gen(function* () {
        const agent = threadAgentOf(reply);
        if (agent === null) {
          return;
        }
        const said = saidIn(reply);
        if (yield* links.heard(agent, said)) {
          return;
        }
        const session = vendorSessionIn(reply.message);
        if (session === null) {
          return;
        }
        const found = yield* linkOf(reply, agent, session);
        if (Option.isNone(found)) {
          return;
        }
        const { holder, link } = found.value;
        const linked = yield* session.mirror
          ? links.mirror(holder, agent, link, said)
          : links.adopt(holder, link);
        if (Option.isSome(linked)) {
          yield* Effect.logInfo("linked a Slack agent session").pipe(
            Effect.annotateLogs({
              runId: linked.value.id,
              harness: session.harness,
              mirrored: session.mirror,
            })
          );
        }
      }).pipe(
        Effect.catchAllCause((cause) =>
          Effect.logWarning("the Slack agent reply was not linked", cause)
        ),
        Effect.withSpan("SlackLinks.seen")
      );

    return AppReplies.of({ seen });
  })
);
