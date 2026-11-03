import type { SealedTables } from "@avazal/crypto/sealed-tables";
import { chatOrg } from "@avazal/db/schema";
import type { ChatOrg } from "@avazal/schema/chat";
import type { ConversationDetail } from "@avazal/schema/chat-api";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import { eq } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { findMember, memberCount } from "./directory";
import { titleGroup } from "./group-titles";
import { conversationFromRow } from "./rows";
import { ChatConversations, ChatOrgs } from "./sealed-tables";
import type { Db } from "./tx";
import type { ConversationViewer } from "./viewer";

const toExternalId = Schema.decodeSync(ExternalId);
const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);

export const conversationDetail = (
  db: Db,
  sealed: typeof SealedTables.Service,
  viewer: ConversationViewer
): Effect.Effect<ConversationDetail | undefined> =>
  Effect.gen(function* () {
    const [row] = yield* sealed.open(ChatConversations, [viewer.conversation]);
    if (row === undefined) {
      return;
    }
    const creator =
      row.createdBy === null
        ? undefined
        : yield* findMember(
            db,
            sealed,
            toWorkspaceId(viewer.workspace.id),
            toExternalId(row.createdBy)
          );
    return {
      conversation: yield* titleGroup(
        db,
        sealed,
        viewer.memberId,
        conversationFromRow(row)
      ),
      memberCount: yield* Effect.promise(() => memberCount(db, row.id)),
      createdBy: creator ?? null,
      createdAt: row.remoteCreatedAt,
    };
  });

export const workspaceOrgs = (
  db: Db,
  sealed: typeof SealedTables.Service,
  workspaceId: ChatWorkspaceId
): Effect.Effect<readonly ChatOrg[]> =>
  Effect.gen(function* () {
    const rows = yield* Effect.promise(() =>
      db.select().from(chatOrg).where(eq(chatOrg.workspaceId, workspaceId))
    );
    const opened = yield* sealed.open(ChatOrgs, rows);
    return opened
      .map(
        (row): ChatOrg => ({
          externalId: toExternalId(row.externalId),
          name: row.name,
          domain: row.domain,
          iconUrl: row.iconUrl,
          isHome: row.isHome,
        })
      )
      .toSorted((left, right) => left.name.localeCompare(right.name));
  });
