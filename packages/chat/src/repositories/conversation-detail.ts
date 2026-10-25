import { chatOrg } from "@avazal/db/schema";
import type { ChatOrg } from "@avazal/schema/chat";
import type { ConversationDetail } from "@avazal/schema/chat-api";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import { asc, eq } from "drizzle-orm";
import { Schema } from "effect";
import { findMember, memberCount } from "./directory";
import { titleGroup } from "./group-titles";
import { conversationFromRow } from "./rows";
import type { Db } from "./tx";
import type { ConversationViewer } from "./viewer";

const toExternalId = Schema.decodeSync(ExternalId);
const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);

export const conversationDetail = async (
  db: Db,
  viewer: ConversationViewer
): Promise<ConversationDetail> => {
  const row = viewer.conversation;
  const creator =
    row.createdBy === null
      ? undefined
      : await findMember(
          db,
          toWorkspaceId(viewer.workspace.id),
          toExternalId(row.createdBy)
        );
  return {
    conversation: await titleGroup(
      db,
      viewer.memberId,
      conversationFromRow(row)
    ),
    memberCount: await memberCount(db, row.id),
    createdBy: creator ?? null,
    createdAt: row.remoteCreatedAt,
  };
};

export const workspaceOrgs = async (
  db: Db,
  workspaceId: ChatWorkspaceId
): Promise<readonly ChatOrg[]> =>
  db
    .select({
      externalId: chatOrg.externalId,
      name: chatOrg.name,
      domain: chatOrg.domain,
      iconUrl: chatOrg.iconUrl,
      isHome: chatOrg.isHome,
    })
    .from(chatOrg)
    .where(eq(chatOrg.workspaceId, workspaceId))
    .orderBy(asc(chatOrg.name))
    .then((rows) =>
      rows.map((org) => ({ ...org, externalId: toExternalId(org.externalId) }))
    );
