import { type ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import type { Bookmark, BookmarkList } from "@avazal/schema/chat/surfaces";
import type { CanvasCommentThread } from "@avazal/schema/documents/canvas-comments";
import {
  DocumentId,
  DocumentRevisionId,
} from "@avazal/schema/documents/documents";
import { withAttachedFiles } from "@avazal/schema/tasks/task-files";
import {
  DEFAULT_TASK_VIEW,
  type Task,
  type TaskSource,
  type TaskView,
} from "@avazal/schema/tasks/tasks";
import { draftBookmark } from "@/chat/saved/bookmark-cache";
import type { SurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { BROKEN_IMAGE_HREF } from "@/components/dev/broken-image";
import { fixtureActivity } from "@/components/dev/chat/backends/fixture-activity";
import { fixtureAgents } from "@/components/dev/chat/backends/fixture-agents";
import { fixtureFields } from "@/components/dev/chat/backends/fixture-fields";
import { FIXTURE_TAB_TITLES } from "@/components/dev/chat/chat-surface-tabs";
import { audioFixtureHref } from "@/components/dev/chat/fixtures/chat-audio-fixtures";
import { FIXTURE_MEMBERS } from "@/components/dev/chat/fixtures/chat-fixture-store";
import { CHAT_FIXTURE_NOW } from "@/components/dev/chat/fixtures/chat-fixtures";
import {
  FIXTURE_BOOKMARKS,
  FIXTURE_CANVAS,
  FIXTURE_FILES,
  FIXTURE_HUDDLES,
  FIXTURE_TASKS,
  fixtureImageHref,
  fixtureLink,
} from "@/components/dev/chat/fixtures/chat-surfaces-fixture";
import {
  FIXTURE_CANVAS_COMMENTS,
  fixtureTaskComments,
  taskComment,
} from "@/components/dev/chat/fixtures/chat-task-comments-fixture";
import { FIXTURE_TODO_HISTORY } from "@/components/dev/chat/fixtures/chat-todo-history-fixture";
import {
  SNIPPET_FILE,
  SNIPPET_HREF,
} from "@/components/dev/chat/fixtures/chat-type-fixtures";
import {
  videoFileEntries,
  videoFixtureHref,
} from "@/components/dev/chat/fixtures/chat-video-fixtures";
import { PILOT_MARKDOWN } from "@/components/dev/files-fixtures";
import { FIXTURE_NOW } from "@/components/dev/mail/fixtures/mail-fixture-builders";
import { later } from "@/components/dev/settle";
import { ApiError } from "@/lib/network/api";
import { replaceById } from "@/lib/replace-by-id";

const REJECTED = 422;
const LATENCY_MS = 250;
const FAIL = /fail/i;

const rejected = (path: string, reason: string) =>
  new ApiError(path, REJECTED, { _tag: "ChatRejected", reason });

const reply = <T>(value: () => T) => later(value, LATENCY_MS);

const FIXTURE_CANVAS_DOCUMENT = {
  node: {
    id: DocumentId.make("doc_pilot_canvas"),
    parentId: null,
    name: FIXTURE_CANVAS.title,
    kind: "file" as const,
    revisionId: DocumentRevisionId.make("drev_pilot_canvas"),
    version: 1,
    updatedAt: "2026-10-28T22:00:00.000Z",
  },
  markdown: PILOT_MARKDOWN,
  draft: null,
  source: {
    provider: "slack",
    remoteId: FIXTURE_CANVAS.fileId,
    url: FIXTURE_CANVAS.link?.webUrl ?? null,
    canWrite: true,
  },
};

const byName = (left: string, right: string) => left.localeCompare(right);

const FIXTURE_ME = "U0CHARLIE";

export const fixtureSurfacesBackend = (
  options: { readonly brokenImages?: boolean; readonly listsOff: boolean } = {
    listsOff: false,
  }
): SurfacesBackend => {
  let bookmarks: BookmarkList = FIXTURE_BOOKMARKS;
  let tasks: TaskSource = FIXTURE_TASKS;
  let view: TaskView = DEFAULT_TASK_VIEW;
  let created = 0;
  const canvases = new Map<string, string>();
  const canvasThreads = new Map<string, readonly CanvasCommentThread[]>([
    [FIXTURE_CANVAS.fileId, FIXTURE_CANVAS_COMMENTS.threads],
  ]);
  let comments = new Map<string, readonly ChatMessage[]>();
  const started = Date.now();
  const activity = fixtureActivity(
    FIXTURE_TODO_HISTORY,
    () => new Date(CHAT_FIXTURE_NOW.getTime() + Date.now() - started)
  );
  const commentsOn = (conversationId: ConversationId, itemId: string) =>
    comments.get(itemId) ??
    fixtureTaskComments(conversationId).get(itemId) ??
    [];
  const replaceTask = (task: Task) => {
    tasks = {
      ...tasks,
      tasks: replaceById(tasks.tasks, task.id, () => task),
    };
    return task;
  };
  const files = (kind: string, sort: string) => {
    const shown = FIXTURE_FILES.filter(
      (entry) => kind === "all" || entry.kind === kind
    );
    const sorted =
      sort === "name"
        ? shown.toSorted((left, right) =>
            byName(left.file.name, right.file.name)
          )
        : shown;
    return {
      files:
        sort === "size"
          ? sorted.toSorted(
              (left, right) => (right.file.size ?? 0) - (left.file.size ?? 0)
            )
          : sorted,
      members: FIXTURE_MEMBERS,
    };
  };
  const taskStore = {
    read: () => tasks,
    write: (next: TaskSource) => {
      tasks = next;
    },
  };
  const saveBookmark = (bookmark: Bookmark) => {
    if (FAIL.test(bookmark.title)) {
      throw rejected("bookmarks", "Bookmarks are turned off for this channel.");
    }
    return bookmark;
  };
  return {
    ...fixtureFields(taskStore),
    ...fixtureAgents(taskStore),
    setMergeRule: () =>
      Promise.reject(rejected("work", "Work item not found.")),
    setArchived: () => Promise.reject(rejected("work", "Work item not found.")),
    setSlackArchived: () => Promise.resolve(),
    fetchFiles: (_workspaceId, input) =>
      reply(() => files(input.kind, input.sort)),
    fetchConversationFiles: (conversationId) =>
      reply(() => ({
        files: [...FIXTURE_FILES, ...videoFileEntries(FIXTURE_NOW)]
          .filter((entry) => entry.conversationId === conversationId)
          .toSorted(
            (left, right) => right.sharedAt.getTime() - left.sharedAt.getTime()
          ),
        members: FIXTURE_MEMBERS,
      })),
    fetchHuddles: () => reply(() => FIXTURE_HUDDLES),
    fetchBookmarks: () => reply(() => bookmarks),
    addBookmark: (_conversationId, body) =>
      reply(() => {
        const saved = saveBookmark(
          draftBookmark(ExternalId.make(`Bk${Date.now()}`), body)
        );
        bookmarks = { bookmarks: [...bookmarks.bookmarks, saved] };
        return saved;
      }),
    editBookmark: (_conversationId, bookmarkId, body) =>
      reply(() => {
        const current = bookmarks.bookmarks.find(
          (entry) => entry.id === bookmarkId
        );
        if (current === undefined) {
          throw rejected("bookmarks", "That bookmark is gone.");
        }
        const saved = saveBookmark({
          ...current,
          title: body.title ?? current.title,
          url: body.url ?? current.url,
        });
        bookmarks = {
          bookmarks: bookmarks.bookmarks.map((entry) =>
            entry.id === bookmarkId ? saved : entry
          ),
        };
        return saved;
      }),
    removeBookmark: (_conversationId, bookmarkId) =>
      reply(() => {
        bookmarks = {
          bookmarks: bookmarks.bookmarks.filter(
            (entry) => entry.id !== bookmarkId && entry.parentId !== bookmarkId
          ),
        };
      }),
    fetchCanvas: (_conversationId, fileId) =>
      reply(() => {
        const title = canvases.get(fileId);
        return title === undefined
          ? FIXTURE_CANVAS
          : { ...FIXTURE_CANVAS, fileId, title, html: "" };
      }),
    readCanvasComments: () => Promise.resolve(null),
    fetchCanvasComments: (_conversationId, fileId) =>
      reply(() => ({
        threads: canvasThreads.get(fileId) ?? [],
        complete: true,
      })),
    startCanvasComment: (conversationId, fileId, block, content) =>
      reply(() => {
        created += 1;
        const threadId = ExternalId.make(
          `1793900000.${String(created).padStart(6, "0")}`
        );
        const message = taskComment(
          conversationId,
          `${threadId}1`,
          FIXTURE_ME,
          new Date(),
          content
        );
        comments = new Map(comments).set(threadId, [message]);
        canvasThreads.set(fileId, [
          ...(canvasThreads.get(fileId) ?? []),
          {
            id: threadId,
            text: block,
            replyCount: 1,
            memberIds: [ExternalId.make(FIXTURE_ME)],
            latestReplyAt: message.sentAt,
          },
        ]);
        return { threadId, message };
      }),
    fetchTabTitles: (_conversationId, fileIds) =>
      reply(() =>
        Object.fromEntries(
          fileIds.map((fileId) => [fileId, FIXTURE_TAB_TITLES[fileId] ?? null])
        )
      ),
    connectCanvas: (_conversationId, fileId) =>
      reply(() => {
        const title = canvases.get(fileId);
        return title === undefined
          ? FIXTURE_CANVAS_DOCUMENT
          : {
              ...FIXTURE_CANVAS_DOCUMENT,
              node: { ...FIXTURE_CANVAS_DOCUMENT.node, name: title },
              markdown: "",
            };
      }),
    fetchTasks: () =>
      reply(() => {
        if (options.listsOff) {
          throw rejected(
            "lists",
            "Lists need a paid Slack plan. This workspace is on the free plan."
          );
        }
        return tasks;
      }),
    fetchTaskView: () => reply(() => view),
    readTaskCommentThread: () => Promise.resolve(null),
    canAskSlack: () => false,
    writeSlackListView: () =>
      Promise.reject(new Error("Saving views to Slack needs the desktop app")),
    commentThroughDesktop: () => Promise.resolve(false),
    postTaskCommentThread: (conversationId, _fileId, itemId) =>
      reply(() => ({
        messages: commentsOn(conversationId, itemId),
        members: tasks.members,
        hasMore: false,
        nextCursor: null,
      })),
    fetchTodoActivity: (_conversationId, _fileId, itemId) =>
      reply(() => activity.read(itemId)),
    fetchTaskComments: (conversationId, _fileId, itemId) =>
      reply(() => ({
        messages: commentsOn(conversationId, itemId),
        members: tasks.members,
        hasMore: false,
        nextCursor: null,
      })),
    commentOnTask: (conversationId, _fileId, itemId, content) =>
      reply(() => {
        const thread = commentsOn(conversationId, itemId);
        const message = taskComment(
          conversationId,
          `1793700000.${String(thread.length).padStart(6, "0")}`,
          FIXTURE_ME,
          new Date(),
          content
        );
        comments = new Map(comments).set(itemId, [...thread, message]);
        return message;
      }),
    saveTaskView: (_conversationId, _fileId, _viewId, next) =>
      reply(() => {
        view = next;
        return view;
      }),
    createSurface: (conversationId, request) =>
      reply(() => {
        created += 1;
        const fileId = ExternalId.make(`F0NEW${created}`);
        canvases.set(fileId, request.title);
        return {
          kind: request._tag === "Canvas" ? "canvas" : "list",
          fileId,
          title: request.title,
          conversationId,
          documentId: null,
          link: fixtureLink(`docs/T0AUTUMN/${fileId}`),
        };
      }),
    createTask: (_conversationId, _fileId, create) =>
      reply(() => {
        created += 1;
        const task: Task = {
          id: ExternalId.make(`Rec0NEW${created}`),
          values: create.values,
          createdAt: null,
          createdBy: null,
          updatedAt: null,
          comments: 0,
          position: null,
          viewPositions: {},
        };
        tasks = { ...tasks, tasks: [...tasks.tasks, task] };
        return task;
      }),
    deleteTask: (_conversationId, _fileId, itemId) =>
      reply(() => {
        tasks = {
          ...tasks,
          tasks: tasks.tasks.filter((entry) => entry.id !== itemId),
        };
      }),
    attachTaskFiles: (_conversationId, _fileId, itemId, attach) =>
      reply(() => {
        const current = tasks.tasks.find((entry) => entry.id === itemId);
        if (current === undefined) {
          throw rejected("lists", "That item is gone.");
        }
        return replaceTask({
          ...current,
          values: {
            ...current.values,
            [attach.fieldId]: withAttachedFiles(
              tasks.fields.find((field) => field.id === attach.fieldId),
              current.values[attach.fieldId],
              attach.fileIds
            ),
          },
        });
      }),
    updateTask: (_conversationId, _fileId, itemId, update) =>
      reply(() => {
        if (
          update.value._tag === "Text" &&
          FAIL.test(plainText(update.value.rich))
        ) {
          throw rejected("lists", "Slack didn't accept that value.");
        }
        const current = tasks.tasks.find((entry) => entry.id === itemId);
        if (current === undefined) {
          throw rejected("lists", "That item is gone.");
        }
        activity.record(current, update);
        return replaceTask({
          ...current,
          values: { ...current.values, [update.fieldId]: update.value },
        });
      }),
    fileHref: (_workspaceId, fileId, variant) => {
      const video = videoFixtureHref(fileId, variant);
      if (video !== undefined) {
        return video;
      }
      const audio = audioFixtureHref(fileId);
      if (audio !== undefined) {
        return audio;
      }
      if (fileId === SNIPPET_FILE.id) {
        return SNIPPET_HREF;
      }
      return options.brokenImages === true
        ? BROKEN_IMAGE_HREF
        : fixtureImageHref(variant);
    },
  };
};
