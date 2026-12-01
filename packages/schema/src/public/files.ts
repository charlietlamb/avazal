import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatSurfacesApi } from "../api/chat/surfaces";
import { Member } from "../chat/chat";
import { ConversationId, SlackBookmarkId } from "../chat/ids";
import {
  Bookmark,
  BookmarkPatch,
  BookmarkRequest,
  FileEntry,
  FileFilter,
  FileSort,
  HuddleEntry,
} from "../chat/surfaces";
import { AgentAuthentication } from "./agent-authentication";
import { ConversationRef, WorkspaceRef } from "./chat";
import { PublicMessage } from "./messages";
import { endpointOf, rpcFrom, rpcList } from "./rpc";

const CONVERSATION = "conversationId comes from conversations_list.";

const BookmarkRef = Schema.Struct({
  ...ConversationRef.fields,
  bookmarkId: SlackBookmarkId,
});

const HuddleItem = Schema.Struct({
  ...HuddleEntry.fields,
  live: Schema.Boolean,
});

export class PublicFilesApi extends HttpApiGroup.make("files")
  .add(
    rpcList("files", "list", endpointOf(ChatSurfacesApi, "files"), {
      scope: "chat:read",
      risk: "read",
      summary: "List shared files",
      description:
        "Files shared in a workspace, or in one channel or DM when conversationId is set: images, PDFs, documents, snippets, canvases and lists. kind narrows by type, query matches names, sort is recent (default), name or size. workspaceId comes from workspaces_list.",
      item: FileEntry,
      filters: {
        ...WorkspaceRef.fields,
        conversationId: Schema.optional(ConversationId),
        kind: Schema.optional(FileFilter),
        sort: Schema.optional(FileSort),
        query: Schema.optional(Schema.String),
      },
      extra: { members: Schema.Array(Member) },
    })
  )
  .middleware(AgentAuthentication) {}

export class PublicPinsApi extends HttpApiGroup.make("pins")
  .add(
    rpcList("pins", "list", endpointOf(ChatSurfacesApi, "pins"), {
      scope: "chat:read",
      risk: "read",
      summary: "List a channel's pinned messages",
      description: `Messages pinned in a channel or DM. Pin and unpin with messages_pin and messages_unpin. ${CONVERSATION}`,
      item: PublicMessage,
      filters: ConversationRef.fields,
      extra: { members: Schema.Array(Member) },
    })
  )
  .middleware(AgentAuthentication) {}

export class PublicHuddlesApi extends HttpApiGroup.make("huddles")
  .add(
    rpcList("huddles", "list", endpointOf(ChatSurfacesApi, "huddles"), {
      scope: "chat:read",
      risk: "read",
      summary: "List live and recent huddles",
      description:
        "Huddles happening now (live is true) and recent ones in a workspace, with who joined and the notes canvas's fileId when there is one. workspaceId comes from workspaces_list.",
      item: HuddleItem,
      filters: WorkspaceRef.fields,
      extra: { members: Schema.Array(Member) },
    })
  )
  .middleware(AgentAuthentication) {}

export class PublicBookmarksApi extends HttpApiGroup.make("bookmarks")
  .add(
    rpcList("bookmarks", "list", endpointOf(ChatSurfacesApi, "bookmarks"), {
      scope: "chat:read",
      risk: "read",
      summary: "List a channel's bookmarks",
      description: `The links and folders bookmarked at the top of a channel or DM. ${CONVERSATION}`,
      item: Bookmark,
      filters: ConversationRef.fields,
    })
  )
  .add(
    rpcFrom("bookmarks", "add", endpointOf(ChatSurfacesApi, "addBookmark"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Bookmark a link in a channel",
      description: `Adds a link to a channel's bookmarks bar for everyone in it. url must start with http:// or https://; emoji is optional. ${CONVERSATION}`,
    }).setPayload(
      Schema.Struct({ ...ConversationRef.fields, ...BookmarkRequest.fields })
    )
  )
  .add(
    rpcFrom(
      "bookmarks",
      "update",
      endpointOf(ChatSurfacesApi, "editBookmark"),
      {
        scope: "chat:write",
        risk: "outward",
        summary: "Edit a channel bookmark",
        description:
          "Changes a bookmark's title, url or emoji; fields you leave out stay as they are. bookmarkId comes from bookmarks_list.",
      }
    ).setPayload(Schema.extend(BookmarkRef, BookmarkPatch))
  )
  .add(
    rpcFrom(
      "bookmarks",
      "remove",
      endpointOf(ChatSurfacesApi, "removeBookmark"),
      {
        scope: "chat:write",
        risk: "outward",
        summary: "Remove a channel bookmark",
        description:
          "Removes a bookmark from a channel for everyone in it. bookmarkId comes from bookmarks_list.",
      }
    ).setPayload(BookmarkRef)
  )
  .middleware(AgentAuthentication) {}
