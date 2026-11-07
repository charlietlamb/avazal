import { Rejected } from "@avazal/chat/domain/errors";
import type { ChatLookupsShape } from "@avazal/chat/repositories/chat-lookups";
import type {
  ChatAccountId,
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import { Effect } from "effect";
import type {
  WriteContextShape,
  WriteError,
  Writer,
} from "../writes/write-context";

export interface SnapshotScope {
  readonly known: ReadonlyMap<string, ConversationId>;
  readonly writer: Writer;
}

export const knownIn =
  (lookups: ChatLookupsShape) =>
  (accountId: ChatAccountId, conversationIds: readonly string[]) =>
    lookups.conversationIds(accountId, [...new Set(conversationIds)]);

export const snapshotScopeIn = (
  context: WriteContextShape,
  lookups: ChatLookupsShape
) => {
  const known = knownIn(lookups);
  return Effect.fn("SnapshotScope.resolve")(function* (
    session: Session,
    workspaceId: ChatWorkspaceId,
    memberId: ExternalId,
    conversationIds: readonly ExternalId[]
  ): Effect.fn.Return<SnapshotScope, WriteError> {
    yield* Effect.annotateCurrentSpan({ workspaceId });
    const writer = yield* context.inWorkspace(session, workspaceId);
    if (memberId !== writer.viewer.memberId) {
      return yield* new Rejected({
        reason: "This browser is signed in to a different Slack account",
      });
    }
    return {
      writer,
      known: yield* known(writer.viewer.accountId, conversationIds),
    };
  });
};
