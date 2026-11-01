import { type ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import type { ImportPlan } from "@avazal/schema/chat-message-import";
import type { Session } from "@avazal/schema/principal";
import { Context, Duration, Effect, Layer, Option } from "effect";
import { MILLIS_PER_SECOND } from "../domain/message-trust";
import { type BackfillPlanItem, BackfillStore } from "./backfill-store";
import { WriteContext, type WriteNotFound } from "./write-context";

const FORWARD_OVERLAP = Duration.minutes(5);

const tsOf = (millis: number) =>
  ExternalId.make(`${Math.floor(millis / MILLIS_PER_SECOND)}.000000`);

const forwardMark = (item: BackfillPlanItem) =>
  Option.orElse(item.latest, () =>
    Option.map(item.progressAt, (at) =>
      tsOf(at.getTime() - Duration.toMillis(FORWARD_OVERLAP))
    )
  );

const backfillOf = (item: BackfillPlanItem) => {
  if (item.completed) {
    return "complete" as const;
  }
  if (item.claimed) {
    return "claimed" as const;
  }
  return Option.isSome(item.progressAt)
    ? ("partial" as const)
    : ("fresh" as const);
};

export class ChatMessageImportPlan extends Context.Tag(
  "@avazal/chat-sync/ChatMessageImportPlan"
)<
  ChatMessageImportPlan,
  {
    readonly plan: (
      session: Session,
      workspaceId: ChatWorkspaceId
    ) => Effect.Effect<ImportPlan, WriteNotFound>;
  }
>() {}

export const ChatMessageImportPlanLive = Layer.effect(
  ChatMessageImportPlan,
  Effect.gen(function* () {
    const context = yield* WriteContext;
    const backfills = yield* BackfillStore;

    const plan = Effect.fn("ChatMessageImportPlan.plan")(function* (
      session: Session,
      workspaceId: ChatWorkspaceId
    ) {
      yield* Effect.annotateCurrentSpan({ workspaceId });
      const writer = yield* context.inWorkspace(session, workspaceId);
      yield* backfills.heartbeat(writer.viewer.accountId);
      const items = yield* backfills.plan(
        writer.workspaceId,
        writer.viewer.accountId
      );
      return {
        memberId: writer.viewer.memberId,
        conversations: items.map((item) => ({
          conversationId: item.conversation.externalId,
          direct: item.direct,
          backfill: backfillOf(item),
          before: Option.getOrNull(item.before),
          latest: Option.getOrNull(forwardMark(item)),
        })),
      };
    });

    return ChatMessageImportPlan.of({ plan });
  })
);
