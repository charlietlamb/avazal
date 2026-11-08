import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { chatConversation, chatMembership } from "@avazal/db/schema";
import type { FileHit, SearchCounts } from "@avazal/schema/chat/api/search";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import { toWorkspaceId } from "@avazal/schema/chat/ids";
import { and, eq, inArray } from "drizzle-orm";
import { Effect } from "effect";
import { conversationFromRow } from "../db/rows";
import type { Db } from "../db/tx";
import type { Viewer } from "../db/viewer";
import { searchMembers } from "../members/directory";
import { titleGroups } from "../members/group-titles";
import type { MemberName } from "../members/member-names";
import { heldBy } from "../members/membership";
import { fileTextQuery } from "../messages/file-text";
import { visibleFiles } from "../messages/visible-files";
import { ChatConversations } from "../sealing/sealed-tables";

const SIDE_LIMIT = 20;
const FILE_CANDIDATES = 200;
const CHANNEL_KINDS = ["channel", "private"];

const visibleTo = (viewer: Viewer) => heldBy(viewer.accountId);

export const searchFiles = (
  db: Db,
  sealed: typeof SealedTables.Service,
  viewer: Viewer,
  text: string
): Effect.Effect<readonly FileHit[]> =>
  Effect.gen(function* () {
    if (fileTextQuery(text) === null) {
      return [];
    }
    const found = yield* visibleFiles(db, sealed, viewer, {
      text,
      limit: FILE_CANDIDATES,
    });
    return found
      .map(
        ({ file, conversationId, sharedBy, sharedAt }): FileHit => ({
          file,
          conversationId,
          sharedBy,
          sharedAt,
        })
      )
      .toSorted(
        (left, right) =>
          (right.sharedAt?.getTime() ?? 0) - (left.sharedAt?.getTime() ?? 0)
      )
      .slice(0, SIDE_LIMIT);
  });

const containsText = (needle: string, values: readonly (string | null)[]) =>
  values.some((value) => value?.toLowerCase().includes(needle) ?? false);

export const searchChannels = (
  db: Db,
  sealed: typeof SealedTables.Service,
  viewer: Viewer,
  text: string
): Effect.Effect<readonly Conversation[]> =>
  Effect.gen(function* () {
    const needle = text.trim().toLowerCase();
    if (needle === "") {
      return [];
    }
    const rows = yield* Effect.promise(() =>
      db
        .select({ conversation: chatConversation })
        .from(chatMembership)
        .innerJoin(
          chatConversation,
          eq(chatConversation.id, chatMembership.conversationId)
        )
        .where(
          and(
            visibleTo(viewer),
            eq(chatConversation.workspaceId, viewer.workspace.id),
            inArray(chatConversation.kind, CHANNEL_KINDS)
          )
        )
    );
    const opened = yield* sealed.open(
      ChatConversations,
      rows.map((row) => row.conversation)
    );
    const matched = opened
      .map(conversationFromRow)
      .filter((conversation) =>
        containsText(needle, [
          conversation.name,
          conversation.topic,
          conversation.purpose,
        ])
      )
      .toSorted((left, right) =>
        (left.name ?? "").localeCompare(right.name ?? "")
      )
      .slice(0, SIDE_LIMIT);
    return yield* titleGroups(db, sealed, viewer.memberId, matched);
  });

export const searchPeople = (
  db: Db,
  sealed: typeof SealedTables.Service,
  viewer: Viewer,
  names: readonly MemberName[],
  text: string
): Effect.Effect<readonly Member[]> =>
  text === ""
    ? Effect.succeed([])
    : searchMembers(
        db,
        sealed,
        toWorkspaceId(viewer.workspace.id),
        names,
        text,
        SIDE_LIMIT
      );

export const emptyCounts: SearchCounts = {
  messages: 0,
  dms: 0,
  files: 0,
  people: 0,
  channels: 0,
  canvases: 0,
};
