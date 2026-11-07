import { type ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import type { ImportPlan } from "@avazal/schema/chat/messages/import";
import type { Session } from "@avazal/schema/principal";
import { Context, Duration, Effect, Layer, Option } from "effect";
import {
  type BackfillPlanItem,
  BackfillStore,
} from "../backfill/backfill-store";
import { WriteContext, type WriteNotFound } from "../writes/write-context";

const FORWARD_OVERLAP = Duration.minutes(5);
const MILLIS_PER_SECOND = 1000;

const tsOf = (millis: number) =>
  ExternalId.make(`${Math.floor(millis / MILLIS_PER_SECOND)}.000000`);

const forwardMark = (item: BackfillPlanItem) =>
  Option.orElse(item.latest, () =>
    Option.map(item.progressAt, (at) =>
      tsOf(at.getTime() - Duration.toMillis(FORWARD_OVERLAP))
    )
  );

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
          backfill: item.phase,
          before: Option.getOrNull(item.before),
          latest: Option.getOrNull(forwardMark(item)),
        })),
      };
    });

    return ChatMessageImportPlan.of({ plan });
  })
);
