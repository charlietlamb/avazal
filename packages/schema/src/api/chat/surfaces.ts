import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { ChatRejected } from "../../chat/api/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  SlackBookmarkId,
  SlackFileId,
  SlackListItemId,
  SlackThreadRootId,
} from "../../chat/ids";
import { ChatMessage } from "../../chat/messages/message";
import {
  ActivityDone,
  ActivityDoneKey,
  ActivityDonePage,
  ChatDraft,
  ChatPreferences,
  ChatPreferencesPatch,
  DraftKey,
  DraftsPage,
  LaterItem,
  LaterKey,
  LaterPage,
  LaterQuery,
  SaveDraftRequest,
  SaveLaterRequest,
} from "../../chat/messages/saved";
import {
  AssignedTodos,
  Bookmark,
  BookmarkList,
  BookmarkPatch,
  BookmarkRequest,
  CanvasDirectory,
  CanvasDocument,
  CreatedSurface,
  FilesPage,
  FilesQuery,
  HuddlesPage,
  MessageList,
  SurfaceCreate,
  TabTitles,
  TabTitlesQuery,
} from "../../chat/surfaces";
import {
  CanvasCommentStart,
  CanvasCommentStarted,
  CanvasComments,
} from "../../documents/canvas-comments";
import {
  TaskCommentCreate,
  TaskComments,
  TaskCommentsQuery,
  TaskCommentThread,
} from "../../tasks/comments";
import {
  Task,
  TaskCreate,
  TaskFilesAttach,
  TaskSource,
  TaskValueUpdate,
  TaskView,
} from "../../tasks/tasks";
import { FieldNotFound, FieldReadOnly } from "../../tasks/todo-fields";
import { Authentication } from "../authentication";

const WorkspaceQuery = Schema.Struct({ workspaceId: ChatWorkspaceId });
const WorkspacePath = Schema.Struct({ workspaceId: ChatWorkspaceId });
const ConversationPath = Schema.Struct({ conversationId: ConversationId });
const BookmarkPath = Schema.Struct({
  ...ConversationPath.fields,
  bookmarkId: SlackBookmarkId,
});
export const FilePath = Schema.Struct({
  ...ConversationPath.fields,
  fileId: SlackFileId,
});
export const ListItemPath = Schema.Struct({
  ...FilePath.fields,
  itemId: SlackListItemId,
});
const TaskViewQuery = Schema.Struct({ view: Schema.optional(Schema.String) });
const DraftParams = Schema.Struct({
  conversationId: DraftKey.fields.conversationId,
  threadRootId: Schema.optional(SlackThreadRootId),
});

export class ChatSavedApi extends HttpApiGroup.make("chatSaved")
  .add(
    HttpApiEndpoint.get("drafts", "/v1/chat/drafts")
      .setUrlParams(WorkspaceQuery)
      .addSuccess(DraftsPage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.put("saveDraft", "/v1/chat/drafts")
      .setPayload(SaveDraftRequest)
      .addSuccess(ChatDraft)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.del("deleteDraft", "/v1/chat/drafts")
      .setUrlParams(DraftParams)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("later", "/v1/chat/later")
      .setUrlParams(LaterQuery)
      .addSuccess(LaterPage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.put("saveLater", "/v1/chat/later")
      .setPayload(SaveLaterRequest)
      .addSuccess(LaterItem)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.del("deleteLater", "/v1/chat/later")
      .setUrlParams(LaterKey)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("activityDone", "/v1/chat/activity/done")
      .setUrlParams(WorkspaceQuery)
      .addSuccess(ActivityDonePage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.put("markActivityDone", "/v1/chat/activity/done")
      .setPayload(ActivityDoneKey)
      .addSuccess(ActivityDone)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.del("undoActivityDone", "/v1/chat/activity/done")
      .setUrlParams(ActivityDoneKey)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("preferences", "/v1/chat/preferences").addSuccess(
      ChatPreferences
    )
  )
  .add(
    HttpApiEndpoint.put("setPreferences", "/v1/chat/preferences")
      .setPayload(ChatPreferencesPatch)
      .addSuccess(ChatPreferences)
  )
  .middleware(Authentication) {}

export class ChatSurfacesApi extends HttpApiGroup.make("chatSurfaces")
  .add(
    HttpApiEndpoint.get("files", "/v1/chat/workspaces/:workspaceId/files")
      .setPath(WorkspacePath)
      .setUrlParams(FilesQuery)
      .addSuccess(FilesPage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("canvases", "/v1/chat/workspaces/:workspaceId/canvases")
      .setPath(WorkspacePath)
      .addSuccess(CanvasDirectory)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("huddles", "/v1/chat/workspaces/:workspaceId/huddles")
      .setPath(WorkspacePath)
      .addSuccess(HuddlesPage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("sent", "/v1/chat/workspaces/:workspaceId/sent")
      .setPath(WorkspacePath)
      .addSuccess(MessageList)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("todos", "/v1/chat/workspaces/:workspaceId/todos")
      .setPath(WorkspacePath)
      .addSuccess(AssignedTodos)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get(
      "conversationFiles",
      "/v1/chat/conversations/:conversationId/files"
    )
      .setPath(ConversationPath)
      .setUrlParams(FilesQuery)
      .addSuccess(FilesPage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("pins", "/v1/chat/conversations/:conversationId/pins")
      .setPath(ConversationPath)
      .addSuccess(MessageList)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "bookmarks",
      "/v1/chat/conversations/:conversationId/bookmarks"
    )
      .setPath(ConversationPath)
      .addSuccess(BookmarkList)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "addBookmark",
      "/v1/chat/conversations/:conversationId/bookmarks"
    )
      .setPath(ConversationPath)
      .setPayload(BookmarkRequest)
      .addSuccess(Bookmark, { status: 201 })
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.patch(
      "editBookmark",
      "/v1/chat/conversations/:conversationId/bookmarks/:bookmarkId"
    )
      .setPath(BookmarkPath)
      .setPayload(BookmarkPatch)
      .addSuccess(Bookmark)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.del(
      "removeBookmark",
      "/v1/chat/conversations/:conversationId/bookmarks/:bookmarkId"
    )
      .setPath(BookmarkPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "createSurface",
      "/v1/chat/conversations/:conversationId/surfaces"
    )
      .setPath(ConversationPath)
      .setPayload(SurfaceCreate)
      .addSuccess(CreatedSurface, { status: 201 })
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "canvas",
      "/v1/chat/conversations/:conversationId/canvases/:fileId"
    )
      .setPath(FilePath)
      .addSuccess(CanvasDocument)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "canvasComments",
      "/v1/chat/conversations/:conversationId/canvases/:fileId/comments"
    )
      .setPath(FilePath)
      .addSuccess(CanvasComments)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "startCanvasComment",
      "/v1/chat/conversations/:conversationId/canvases/:fileId/comments"
    )
      .setPath(FilePath)
      .setPayload(CanvasCommentStart)
      .addSuccess(CanvasCommentStarted)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "tabTitles",
      "/v1/chat/conversations/:conversationId/tab-titles"
    )
      .setPath(ConversationPath)
      .setUrlParams(TabTitlesQuery)
      .addSuccess(TabTitles)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "tasks",
      "/v1/chat/conversations/:conversationId/lists/:fileId"
    )
      .setPath(FilePath)
      .addSuccess(TaskSource)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "createTask",
      "/v1/chat/conversations/:conversationId/lists/:fileId/items"
    )
      .setPath(FilePath)
      .setPayload(TaskCreate)
      .addSuccess(Task)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.patch(
      "updateTask",
      "/v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId"
    )
      .setPath(ListItemPath)
      .setPayload(TaskValueUpdate)
      .addSuccess(Task)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
      .addError(FieldNotFound)
      .addError(FieldReadOnly)
  )
  .add(
    HttpApiEndpoint.del(
      "deleteTask",
      "/v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId"
    )
      .setPath(ListItemPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "attachTaskFiles",
      "/v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId/files"
    )
      .setPath(ListItemPath)
      .setPayload(TaskFilesAttach)
      .addSuccess(Task)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "taskComments",
      "/v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId/comments"
    )
      .setPath(ListItemPath)
      .setUrlParams(TaskCommentsQuery)
      .addSuccess(TaskComments)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "taskCommentThread",
      "/v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId/comments/thread"
    )
      .setPath(ListItemPath)
      .setPayload(TaskCommentThread)
      .addSuccess(TaskComments)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "commentOnTask",
      "/v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId/comments"
    )
      .setPath(ListItemPath)
      .setPayload(TaskCommentCreate)
      .addSuccess(ChatMessage)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "taskView",
      "/v1/chat/conversations/:conversationId/lists/:fileId/view"
    )
      .setPath(FilePath)
      .setUrlParams(TaskViewQuery)
      .addSuccess(TaskView)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.put(
      "saveTaskView",
      "/v1/chat/conversations/:conversationId/lists/:fileId/view"
    )
      .setPath(FilePath)
      .setUrlParams(TaskViewQuery)
      .setPayload(TaskView)
      .addSuccess(TaskView)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
