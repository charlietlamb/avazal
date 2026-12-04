import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { chatEmoji } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import type { MemberProfile } from "@avazal/schema/chat/api/read";
import type { ChatEmoji } from "@avazal/schema/chat/chat";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import { asc, eq } from "drizzle-orm";
import { Effect, Option } from "effect";
import { forViewer } from "../db/read-viewer";
import { viewerIn, viewerOf } from "../db/viewer";
import { findMember, searchMembers, visibleFile } from "../members/directory";
import type { MemberNames } from "../members/member-names";
import { conversationDetail } from "../messages/conversation-detail";

const traced = tracedQuery("ChatReads");

export const directoryRead = (
  db: typeof Database.Service,
  sealed: typeof SealedTables.Service,
  memberNames: typeof MemberNames.Service
) => {
  const emoji = (session: Session, workspaceId: ChatWorkspaceId) =>
    traced("emoji")(async () => {
      const viewer = await viewerIn(db, session, workspaceId);
      if (viewer === undefined) {
        return Option.none<readonly ChatEmoji[]>();
      }
      const rows = await db
        .select({
          name: chatEmoji.name,
          url: chatEmoji.url,
          aliasFor: chatEmoji.aliasFor,
        })
        .from(chatEmoji)
        .where(eq(chatEmoji.workspaceId, workspaceId))
        .orderBy(asc(chatEmoji.name));
      return Option.some<readonly ChatEmoji[]>(rows);
    });

  const conversation = (session: Session, conversationId: ConversationId) =>
    forViewer("conversation")(
      () => viewerOf(db, session, conversationId),
      (viewer) =>
        Effect.map(conversationDetail(db, sealed, viewer), Option.fromNullable)
    );

  const member = (
    session: Session,
    workspaceId: ChatWorkspaceId,
    memberId: ExternalId
  ) =>
    forViewer("member")(
      () => viewerIn(db, session, workspaceId),
      () =>
        Effect.map(findMember(db, sealed, workspaceId, memberId), (found) =>
          Option.map(
            Option.fromNullable(found),
            (profile): MemberProfile => ({ member: profile, presence: null })
          )
        )
    );

  const members = (
    session: Session,
    workspaceId: ChatWorkspaceId,
    query: string,
    limit?: number
  ) =>
    forViewer("members")(
      () => viewerIn(db, session, workspaceId),
      () =>
        Effect.gen(function* () {
          const names = yield* memberNames.of(workspaceId);
          return Option.some(
            yield* searchMembers(db, sealed, workspaceId, names, query, limit)
          );
        })
    );

  const file = (
    session: Session,
    workspaceId: ChatWorkspaceId,
    fileId: ExternalId
  ) =>
    forViewer("file")(
      () => viewerIn(db, session, workspaceId),
      (viewer) =>
        Effect.map(visibleFile(db, sealed, viewer, fileId), Option.fromNullable)
    );

  return { emoji, conversation, member, members, file };
};
