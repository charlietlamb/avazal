import type { ChatLookupsShape } from "@avazal/chat/chat-lookups";
import { Rejected } from "@avazal/chat/errors";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { Session } from "@avazal/schema/principal";
import { Effect } from "effect";
import type { WriteContextShape, WriteError, Writer } from "./write-context";

export interface SnapshotScope {
  readonly known: ReadonlyMap<string, ConversationId>;
  readonly writer: Writer;
}

export const snapshotScopeIn =
  (context: WriteContextShape, lookups: ChatLookupsShape) =>
  (
    session: Session,
    workspaceId: ChatWorkspaceId,
    memberId: ExternalId,
    conversationIds: readonly ExternalId[]
  ): Effect.Effect<SnapshotScope, WriteError> =>
    Effect.gen(function* () {
      const writer = yield* context.inWorkspace(session, workspaceId);
      if (memberId !== writer.viewer.memberId) {
        return yield* new Rejected({
          reason: "This browser is signed in to a different Slack account",
        });
      }
      const known = yield* lookups.conversationIds(writer.viewer.accountId, [
        ...new Set(conversationIds),
      ]);
      return { writer, known };
    }).pipe(Effect.withSpan("snapshotScope", { attributes: { workspaceId } }));
