import { Schema } from "effect";
import { DocumentId } from "../documents/documents";
import { ProviderLink } from "../providers/link";
import { NewListField } from "../tasks/tasks";
import { Member } from "./chat";
import {
  ConversationId,
  ExternalId,
  SlackBookmarkId,
  SlackFileId,
  SlackListItemId,
  SlackMemberId,
  SlackMessageId,
} from "./ids";
import { ChatFile, ChatMessage } from "./messages/message";

export const Bookmark = Schema.Struct({
  id: SlackBookmarkId,
  kind: Schema.Literal("link", "folder"),
  title: Schema.String,
  url: Schema.NullOr(Schema.String),
  emoji: Schema.NullOr(Schema.String),
  iconUrl: Schema.NullOr(Schema.String),
  parentId: Schema.NullOr(SlackBookmarkId),
});
export type Bookmark = typeof Bookmark.Type;

export const BookmarkList = Schema.Struct({
  bookmarks: Schema.Array(Bookmark),
});
export type BookmarkList = typeof BookmarkList.Type;

export const BookmarkRequest = Schema.Struct({
  title: Schema.String.pipe(Schema.minLength(1)),
  url: Schema.String.pipe(Schema.pattern(/^https?:\/\//)),
  emoji: Schema.optional(Schema.String),
});
export type BookmarkRequest = typeof BookmarkRequest.Type;

export const BookmarkPatch = Schema.partial(BookmarkRequest);
export type BookmarkPatch = typeof BookmarkPatch.Type;

export const FileKind = Schema.Literal(
  "canvases",
  "lists",
  "images",
  "pdfs",
  "documents",
  "spreadsheets",
  "snippets",
  "other"
);
export type FileKind = typeof FileKind.Type;

export const FileFilter = Schema.Union(Schema.Literal("all"), FileKind);
export type FileFilter = typeof FileFilter.Type;

export const FileSort = Schema.Literal("recent", "name", "size");
export type FileSort = typeof FileSort.Type;

export const FileEntry = Schema.Struct({
  file: ChatFile,
  kind: FileKind,
  conversationId: Schema.NullOr(ConversationId),
  messageId: Schema.NullOr(SlackMessageId),
  sharedBy: Schema.NullOr(SlackMemberId),
  sharedAt: Schema.Date,
});
export type FileEntry = typeof FileEntry.Type;

export const FilesPage = Schema.Struct({
  files: Schema.Array(FileEntry),
  members: Schema.Array(Member),
});
export type FilesPage = typeof FilesPage.Type;

export const DirectoryKind = Schema.Literal("canvas", "list");
export type DirectoryKind = typeof DirectoryKind.Type;

export const CanvasEntry = Schema.Struct({
  kind: Schema.optionalWith(DirectoryKind, { default: () => "canvas" }),
  fileId: SlackFileId,
  title: Schema.NullOr(Schema.String),
  conversationId: ConversationId,
  documentId: Schema.NullOr(DocumentId),
});
export type CanvasEntry = typeof CanvasEntry.Type;

const SurfaceTitle = Schema.Trim.pipe(
  Schema.minLength(1),
  Schema.maxLength(255)
);

export const SurfaceCreate = Schema.Union(
  Schema.TaggedStruct("Canvas", { title: SurfaceTitle }),
  Schema.TaggedStruct("List", {
    title: SurfaceTitle,
    fields: Schema.Array(NewListField).pipe(Schema.maxItems(50)),
  })
);
export type SurfaceCreate = typeof SurfaceCreate.Type;

export const CreatedSurface = Schema.Struct({
  ...CanvasEntry.fields,
  link: Schema.optionalWith(Schema.NullOr(ProviderLink), {
    default: () => null,
  }),
});
export type CreatedSurface = typeof CreatedSurface.Type;

export const CanvasDirectory = Schema.Struct({
  canvases: Schema.Array(CanvasEntry),
});
export type CanvasDirectory = typeof CanvasDirectory.Type;

export const FilesQuery = Schema.Struct({
  kind: Schema.optionalWith(FileFilter, { default: () => "all" }),
  sort: Schema.optionalWith(FileSort, { default: () => "recent" }),
  query: Schema.optional(Schema.String),
});

export const HuddleEntry = Schema.Struct({
  conversationId: ConversationId,
  messageId: SlackMessageId,
  startedAt: Schema.Date,
  endedAt: Schema.NullOr(Schema.Date),
  memberIds: Schema.Array(SlackMemberId),
  notesFileId: Schema.NullOr(SlackFileId),
  replyCount: Schema.NonNegativeInt,
  join: Schema.NullOr(ProviderLink),
});
export type HuddleEntry = typeof HuddleEntry.Type;

export const HuddlesPage = Schema.Struct({
  live: Schema.Array(HuddleEntry),
  recent: Schema.Array(HuddleEntry),
  members: Schema.Array(Member),
});
export type HuddlesPage = typeof HuddlesPage.Type;

export const CanvasDocument = Schema.Struct({
  fileId: SlackFileId,
  title: Schema.String,
  html: Schema.String,
  editedBy: Schema.NullOr(ExternalId),
  editedAt: Schema.NullOr(Schema.Date),
  link: Schema.NullOr(ProviderLink),
});
export type CanvasDocument = typeof CanvasDocument.Type;

export const MAX_TAB_TITLES = 20;

export const TabTitlesQuery = Schema.Struct({
  fileIds: Schema.split(",").pipe(
    Schema.compose(
      Schema.Array(ExternalId).pipe(Schema.maxItems(MAX_TAB_TITLES))
    )
  ),
});
export type TabTitlesQuery = typeof TabTitlesQuery.Type;

export const TabTitles = Schema.Record({
  key: Schema.String,
  value: Schema.NullOr(Schema.String),
});
export type TabTitles = typeof TabTitles.Type;

export const AssignedTodo = Schema.Struct({
  conversationId: ConversationId,
  fileId: SlackFileId,
  itemId: SlackListItemId,
  title: Schema.String,
  listTitle: Schema.NullOr(Schema.String),
  done: Schema.Boolean,
  commentCount: Schema.NonNegativeInt,
  updatedAt: Schema.Date,
});
export type AssignedTodo = typeof AssignedTodo.Type;

export const AssignedTodos = Schema.Struct({
  todos: Schema.Array(AssignedTodo),
});
export type AssignedTodos = typeof AssignedTodos.Type;

export const MessageList = Schema.Struct({
  messages: Schema.Array(ChatMessage),
  members: Schema.Array(Member),
});
export type MessageList = typeof MessageList.Type;
