import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { chatOrg } from "@avazal/db/schema";
import type { ConversationDetail } from "@avazal/schema/chat/api/read";
import type { ChatOrg } from "@avazal/schema/chat/chat";
import {
  type ChatWorkspaceId,
  toExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { conversationFromRow } from "../db/rows";
import type { Db } from "../db/tx";
import type { ConversationViewer } from "../db/viewer";
import { findMember, memberCount } from "../members/directory";
import { titleGroup } from "../members/group-titles";
import { ChatConversations, ChatOrgs } from "../sealing/sealed-tables";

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
