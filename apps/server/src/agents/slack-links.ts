import { RunLinks } from "@avazal/agents/services/run-links";
import { agentRequests } from "@avazal/chat-sync/repositories/agent-requests";
import {
  AppReplies,
  type AppReply,
} from "@avazal/chat-sync/services/surfaces/app-replies";
import { vendorSessionIn } from "@avazal/schema/agents/runs/vendor-reply";
import { ExternalId } from "@avazal/schema/chat/ids";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { Effect, Layer, Option } from "effect";

export const SlackLinksLive = Layer.effect(
  AppReplies,
  Effect.gen(function* () {
    const { mentionOf, placeOf, requesterOf } = yield* agentRequests;
    const links = yield* RunLinks;

    const seen = (reply: AppReply) =>
      Effect.gen(function* () {
        const { author, content, thread } = reply.message;
        const session = vendorSessionIn(author, content);
        if (
          session === null ||
          thread === null ||
          author._tag !== "App" ||
          author.memberId === null
        ) {
          return;
        }
        const mention = yield* mentionOf(reply, thread.rootId, author.memberId);
        if (Option.isNone(mention)) {
          return;
        }
        const asked = mention.value;
        const requester = yield* requesterOf(
          reply,
          asked.authorExternalId ?? ""
        );
        if (Option.isNone(requester)) {
          return;
        }
        const place = yield* placeOf(reply);
        const prompt = plainText(asked.content).trim() || "Slack request";
        const adopted = yield* links.adopt(
          {
            organizationId: reply.organizationId,
            userId: requester.value.userId,
          },
          {
            by: requester.value.name,
            harness: session.harness,
            sessionId: session.sessionId,
            prompt,
            source: {
              _tag: "ChatThread",
              conversationId: reply.conversationId,
              threadRootId: ExternalId.make(thread.rootId),
              messageId: ExternalId.make(asked.externalId),
              label: `${place} · ${requester.value.name}'s thread`,
            },
          }
        );
        if (Option.isSome(adopted)) {
          yield* Effect.logInfo("linked a Slack agent session").pipe(
            Effect.annotateLogs({
              runId: adopted.value.id,
              harness: session.harness,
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
