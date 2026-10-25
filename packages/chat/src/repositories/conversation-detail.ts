import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import { chatOrg } from "@avazal/db/schema";
import type { ChatOrg } from "@avazal/schema/chat";
import type { ConversationDetail } from "@avazal/schema/chat-api";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import { eq } from "drizzle-orm";
import { Schema } from "effect";
import { findMember, memberCount } from "./directory";
import { titleGroup } from "./group-titles";
import { conversationFromRow } from "./rows";
import { orgCells, workspaceRowId } from "./sealed-rows";
import type { Db } from "./tx";
import type { ConversationViewer } from "./viewer";

const toExternalId = Schema.decodeSync(ExternalId);
const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);

export const conversationDetail = async (
  db: Db,
  keys: ScopeKeys,
  viewer: ConversationViewer
): Promise<ConversationDetail> => {
  const row = viewer.conversation;
  const creator =
    row.createdBy === null
      ? undefined
      : await findMember(
          db,
          keys,
          toWorkspaceId(viewer.workspace.id),
          toExternalId(row.createdBy)
        );
  return {
    conversation: await titleGroup(
      db,
      keys,
      viewer.memberId,
      conversationFromRow(keys, row)
    ),
    memberCount: await memberCount(db, row.id),
    createdBy: creator ?? null,
    createdAt: row.remoteCreatedAt,
  };
};

export const workspaceOrgs = async (
  db: Db,
  keys: ScopeKeys,
  workspaceId: ChatWorkspaceId
): Promise<readonly ChatOrg[]> => {
  const rows = await db
    .select()
    .from(chatOrg)
    .where(eq(chatOrg.workspaceId, workspaceId));
  return rows
    .map(
      (row): ChatOrg => ({
        externalId: toExternalId(row.externalId),
        ...orgCells.open(keys, workspaceRowId(row), row),
        isHome: row.isHome,
      })
    )
    .toSorted((left, right) => left.name.localeCompare(right.name));
};
