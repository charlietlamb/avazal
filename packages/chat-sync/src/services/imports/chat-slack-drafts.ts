import { ChatLookups } from "@avazal/chat/repositories/chat-lookups";
import {
  ChatDrafts,
  type SlackDraftRow,
} from "@avazal/chat/repositories/messages/chat-drafts";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { isBlankRichText } from "@avazal/schema/chat/messages/rich-text";
import type {
  SlackDraftItem,
  SlackDraftsImported,
  SlackDraftsSnapshot,
} from "@avazal/schema/chat/messages/slack-drafts";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer } from "effect";
import { snapshotScopeIn } from "../ingest/snapshot-scope";
import { WriteContext, type WriteError } from "../writes/write-context";

const keyOf = (item: SlackDraftItem) =>
  `${item.conversationId}:${item.threadRootId ?? ""}`;

/* Slack keeps one draft per destination; if a snapshot repeats one, the newest wins. */
const newestPerKey = (items: readonly SlackDraftItem[]) => {
  const newest = new Map<string, SlackDraftItem>();
  for (const item of items) {
    const current = newest.get(keyOf(item));
    if (current === undefined || current.updatedAt < item.updatedAt) {
      newest.set(keyOf(item), item);
    }
  }
  return [...newest.values()];
};

export class ChatSlackDrafts extends Context.Tag(
  "@avazal/chat-sync/ChatSlackDrafts"
)<
  ChatSlackDrafts,
  {
    readonly importSnapshot: (
      session: Session,
      workspaceId: ChatWorkspaceId,
      snapshot: SlackDraftsSnapshot
    ) => Effect.Effect<SlackDraftsImported, WriteError>;
  }
>() {}

export const ChatSlackDraftsLive = Layer.effect(
  ChatSlackDrafts,
  Effect.gen(function* () {
    const lookups = yield* ChatLookups;
    const drafts = yield* ChatDrafts;
    const snapshotScope = snapshotScopeIn(yield* WriteContext, lookups);

    const importSnapshot = Effect.fn("ChatSlackDrafts.importSnapshot")(
      function* (
        session: Session,
        workspaceId: ChatWorkspaceId,
        snapshot: SlackDraftsSnapshot
      ) {
        yield* Effect.annotateCurrentSpan({
          workspaceId,
          count: snapshot.drafts.length,
        });
        const unique = newestPerKey(snapshot.drafts);
        const { writer, known } = yield* snapshotScope(
          session,
          workspaceId,
          snapshot.memberId,
          unique.map((item) => item.conversationId)
        );
        const rows: SlackDraftRow[] = unique.flatMap((item) => {
          const conversationId = known.get(item.conversationId);
          return conversationId === undefined || isBlankRichText(item.content)
            ? []
            : [{ ...item, conversationId }];
        });
        const result = yield* drafts.replaceSlack(
          {
            accountId: writer.viewer.accountId,
            organizationId: writer.scope.organizationId,
            workspaceId: writer.workspaceId,
          },
          rows,
          snapshot.readAt
        );
        return { ...result, skipped: unique.length - rows.length };
      }
    );

    return ChatSlackDrafts.of({ importSnapshot });
  })
);
