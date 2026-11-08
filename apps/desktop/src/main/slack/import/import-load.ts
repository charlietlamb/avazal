import type { SlackConnectionRef } from "@avazal/schema/chat/connections/connection-ref";
import type { ImportPlanConversation } from "@avazal/schema/chat/messages/import";
import { Effect, Option } from "effect";
import { signedInAs } from "../session/slack-account";
import type { SlackWeb } from "../transport/web-api";
import type { ImportApi } from "./import-api";
import { type Counts, hasNewer, importOrder } from "./import-order";
import { channelOf, type ImportState } from "./import-state";
import { FORWARD, HOT, ImportTask, type JobInput } from "./import-task";

interface LoadDeps {
  readonly api: typeof ImportApi.Service;
  readonly offer: (input: JobInput) => Effect.Effect<boolean>;
  readonly state: ImportState;
  readonly web: typeof SlackWeb.Service;
}

export const makeWorkspaceLoader = ({ api, offer, state, web }: LoadDeps) => {
  const queueWork = (
    workspaceId: string,
    ordered: readonly ImportPlanConversation[],
    counts: Counts,
    resuming: ReadonlySet<string>
  ) =>
    Effect.forEach(
      ordered,
      (conversation) =>
        Effect.gen(function* () {
          const target = {
            workspaceId,
            conversationId: conversation.conversationId,
          };
          if (conversation.backfill === "claimed") {
            return;
          }
          if (conversation.backfill !== "complete") {
            yield* offer({
              task: ImportTask.History(target),
              rank: HOT,
              background: conversation.backfill === "partial",
            });
          }
          if (
            hasNewer(counts, conversation) ||
            resuming.has(conversation.conversationId)
          ) {
            yield* offer({
              task: ImportTask.Forward(target),
              rank: FORWARD,
              background: false,
            });
          }
        }),
      { discard: true }
    );

  const load = (connection: SlackConnectionRef) =>
    Effect.gen(function* () {
      const { teamId, workspaceId } = connection;
      if (!(yield* signedInAs(web, connection))) {
        return yield* state.drop(workspaceId, "account_mismatch");
      }
      const plan = yield* api.plan(workspaceId);
      const counts = yield* web.counts(teamId).pipe(
        Effect.tapError((error) =>
          Effect.logWarning("slack counts unavailable").pipe(
            Effect.annotateLogs({ reason: error._tag })
          )
        ),
        Effect.option
      );
      const ordered = importOrder(plan.conversations, counts);
      const previous = yield* state.workspace(workspaceId);
      const progressOf = (conversationId: string) =>
        Option.getOrUndefined(previous)?.channels.get(conversationId)
          ?.forward ?? null;
      yield* state.put(workspaceId, {
        connection,
        memberId: plan.memberId,
        channels: new Map(
          ordered.map((conversation) => [
            conversation.conversationId,
            channelOf(conversation, progressOf(conversation.conversationId)),
          ])
        ),
      });
      const resuming = new Set(
        ordered
          .map((conversation) => conversation.conversationId)
          .filter((conversationId) => progressOf(conversationId) !== null)
      );
      yield* state.setStatus(workspaceId, "ok");
      yield* queueWork(workspaceId, ordered, counts, resuming);
    });

  return load;
};
