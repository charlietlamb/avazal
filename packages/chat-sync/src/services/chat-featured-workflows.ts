import { Rejected } from "@avazal/chat/errors";
import type {
  FeaturedWorkflowCommand,
  FeaturedWorkflowList,
} from "@avazal/schema/chat-featured-workflows";
import type { ConversationId } from "@avazal/schema/chat-ids";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer } from "effect";
import {
  type ConversationWriter,
  requireOperation,
  WriteContext,
  type WriteError,
} from "./write-context";

const SCOPE_SEPARATOR = /[ ,]+/;

const unavailable = new Rejected({
  reason: "Featured workflows are not available here",
});
const read = (writer: ConversationWriter) => {
  if (
    writer.viewer.workspace.provider === "slack" &&
    !writer.viewer.scope?.split(SCOPE_SEPARATOR).includes("bookmarks:read")
  ) {
    return Effect.fail(
      new Rejected({ reason: "Reconnect Slack to grant bookmarks:read" })
    );
  }
  return writer.run((chat) =>
    chat.featuredWorkflows
      ? chat.featuredWorkflows(writer.conversationExternalId)
      : Effect.fail(unavailable)
  );
};

export class ChatFeaturedWorkflows extends Context.Tag(
  "@avazal/chat-sync/ChatFeaturedWorkflows"
)<
  ChatFeaturedWorkflows,
  {
    readonly list: (
      session: Session,
      conversationId: ConversationId
    ) => Effect.Effect<FeaturedWorkflowList, WriteError>;
    readonly write: (
      session: Session,
      conversationId: ConversationId,
      command: FeaturedWorkflowCommand
    ) => Effect.Effect<FeaturedWorkflowList, WriteError>;
  }
>() {}

export const ChatFeaturedWorkflowsLive = Layer.effect(
  ChatFeaturedWorkflows,
  Effect.gen(function* () {
    const context = yield* WriteContext;
    return ChatFeaturedWorkflows.of({
      list: (session, conversationId) =>
        Effect.gen(function* () {
          const writer = yield* context.inConversation(session, conversationId);
          return { workflows: yield* read(writer) };
        }).pipe(Effect.withSpan("ChatFeaturedWorkflows.list")),
      write: (session, conversationId, command) =>
        Effect.gen(function* () {
          const writer = yield* context.inConversation(session, conversationId);
          yield* requireOperation(writer, "featuredWorkflows");
          if (command._tag === "Set" && command.expectedTriggerIds) {
            const current = yield* read(writer);
            if (
              current.length !== command.expectedTriggerIds.length ||
              !current.every(
                (item, index) => item.id === command.expectedTriggerIds?.[index]
              )
            ) {
              return yield* new Rejected({
                reason:
                  "Featured workflows changed in Slack. Reload them before saving your order.",
              });
            }
          }
          yield* writer.run((chat) =>
            chat.mutateFeaturedWorkflows
              ? chat.mutateFeaturedWorkflows(
                  writer.conversationExternalId,
                  command
                )
              : Effect.fail(unavailable)
          );
          const workflows = yield* read(writer).pipe(
            Effect.catchAllCause(() =>
              Effect.fail(
                new Rejected({
                  reason:
                    "Saved in Slack. Refresh to see the featured workflows.",
                  outcome: "delivered",
                })
              )
            )
          );
          const ids = workflows.map((workflow) => workflow.id);
          const matches =
            command._tag === "Set"
              ? ids.length === command.triggerIds.length &&
                ids.every((id, index) => id === command.triggerIds[index])
              : command.triggerIds.every(
                  (id) => ids.includes(id) === (command._tag === "Add")
                );
          if (!matches) {
            return yield* new Rejected({
              reason:
                "Slack accepted this change, but the featured workflows differ. Refresh before changing them again.",
              outcome: "delivered",
            });
          }
          return { workflows };
        }).pipe(Effect.withSpan("ChatFeaturedWorkflows.write")),
    });
  })
);
