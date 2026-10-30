import { randomUUID } from "node:crypto";
import { ChatOperations } from "@avazal/chat/chat-operations";
import { Rejected } from "@avazal/chat/errors";
import { WriteContext, type WriteError } from "@avazal/chat-sync/write-context";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import type { OperationHeaders } from "@avazal/schema/chat-operation-result";
import type { Session } from "@avazal/schema/principal";
import { Clock, Effect, type Schema } from "effect";

type Target =
  | { readonly workspaceId: ChatWorkspaceId }
  | { readonly conversationId: ConversationId };
export const journaled = <A, I>(
  session: Session,
  target: Target,
  headers: OperationHeaders | undefined,
  action: string,
  command: unknown,
  schema: Schema.Schema<A, I>,
  run: Effect.Effect<A, WriteError>
) =>
  Effect.gen(function* () {
    const context = yield* WriteContext;
    const writer = yield* "workspaceId" in target
      ? context.inWorkspace(session, target.workspaceId)
      : context.inConversation(session, target.conversationId);
    const operations = yield* ChatOperations;
    const now = yield* Clock.currentTimeMillis;
    return yield* operations.execute(
      writer.viewer,
      headers?.["x-avazal-operation-id"] ?? `${now}_${randomUUID()}`,
      action,
      { target, command },
      schema,
      run.pipe(
        Effect.mapError((error) =>
          error._tag === "WriteNotFound"
            ? new Rejected({
                reason: "This account or conversation is no longer available",
              })
            : error
        )
      )
    );
  });
