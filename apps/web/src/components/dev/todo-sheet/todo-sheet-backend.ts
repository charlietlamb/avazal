import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { SlackListViewWrite } from "@avazal/schema/desktop/slack/slack-list-requests";
import { withAttachedFiles } from "@avazal/schema/tasks/task-files";
import type { Task, TaskSource, TaskView } from "@avazal/schema/tasks/tasks";
import { WorkItemId } from "@avazal/schema/tasks/work";
import type { SurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { fixtureSurfacesBackend } from "@/components/dev/chat/backends/chat-surfaces-backend";
import { fixtureActivity } from "@/components/dev/chat/backends/fixture-activity";
import { fixtureAgents } from "@/components/dev/chat/backends/fixture-agents";
import { fixtureFields } from "@/components/dev/chat/backends/fixture-fields";
import { taskComment } from "@/components/dev/chat/fixtures/chat-task-comments-fixture";
import { later, pending } from "@/components/dev/settle";
import {
  sheetTaskId,
  TODO_SHEET_CONVERSATION,
  TODO_SHEET_FIELDS,
  TODO_SHEET_FILE,
  TODO_SHEET_MEMBERS,
  TODO_SHEET_TODAY,
} from "@/components/dev/todo-sheet/todo-sheet-fixture";
import type { TodoSheetScene } from "@/components/dev/todo-sheet/todo-sheet-scenes";
import { ApiError } from "@/lib/network/api";
import { replaceById } from "@/lib/replace-by-id";
import { withSavedShape } from "@/tasks/views/list-views";

const TODO_SHEET_SAVED = "todo-sheet:saved";

const LATENCY_MS = 120;
const REJECTED = 422;
const NOT_FOUND = 404;

const reply = <T>(value: () => T) => later(value, LATENCY_MS);

const paragraph = (text: string) => ({
  blocks: [
    { _tag: "Section" as const, inlines: [{ _tag: "Text" as const, text }] },
  ],
});

const at = (minute: number) => new Date(2026, 10, 4, 10, minute);

const COMMENTS: ReadonlyMap<string, readonly ChatMessage[]> = new Map([
  [
    sheetTaskId(3),
    [
      taskComment(
        TODO_SHEET_CONVERSATION,
        "1793700000.000301",
        "U0TANVIR5",
        at(2),
        paragraph("Same thing happened on the Readymag account.")
      ),
      taskComment(
        TODO_SHEET_CONVERSATION,
        "1793700000.000302",
        "U0OWEN6",
        at(2),
        paragraph("I'll check the Stripe side.")
      ),
    ],
  ],
]);

const createdView = (id: string, write: SlackListViewWrite, name: string) => ({
  id,
  name,
  kind: "table" as const,
  preset: null,
  columns: write.columns,
  filters: [],
  sorts: [],
  groupBy: null,
  showCompleted: true,
});

const rejected = (reason: string) =>
  new ApiError("lists", REJECTED, { _tag: "ChatRejected", reason });

const sourceOf = (scene: TodoSheetScene): TaskSource => ({
  ref: {
    _tag: "SlackList",
    conversationId: TODO_SHEET_CONVERSATION,
    fileId: TODO_SHEET_FILE,
  },
  title: "Todo",
  fields: [...TODO_SHEET_FIELDS, ...(scene.fields ?? [])].map((field) => ({
    ...field,
    editable: field.editable && !scene.readOnly,
  })),
  tasks: scene.tasks,
  members: TODO_SHEET_MEMBERS,
  link: {
    webUrl: "https://app.slack.com/client/T0AUTUMN/C0TEAM",
    appUrl: "slack://channel?team=T0AUTUMN&id=C0TEAM",
  },
  capabilities: {
    create: !scene.readOnly,
    comments: scene.comments === "link" ? "link" : "native",
  },
  views: scene.views,
  defaultView: null,
});

const loadOutcome = (scene: TodoSheetScene, source: TaskSource) => {
  switch (scene.failure) {
    case "load":
      return Promise.reject(
        new ApiError("lists", REJECTED, {
          _tag: "ChatRejected",
          reason: "Slack didn't answer in time. Your other tabs still work.",
        })
      );
    case "access":
      return Promise.reject(new ApiError("lists", NOT_FOUND, null));
    default:
      return scene.loading ? pending<TaskSource>() : reply(() => source);
  }
};

export type BeforeFixtureStart = () => Promise<string | null>;

export const todoSheetBackend = (
  scene: TodoSheetScene,
  mergeRule = false
): SurfacesBackend &
  Pick<ReturnType<typeof fixtureAgents>, "changeCaptain" | "selfClaim"> & {
    readonly setBeforeStart: (beforeStart: BeforeFixtureStart | null) => void;
  } => {
  let source = sourceOf(scene);
  if (mergeRule) {
    source = {
      ...source,
      tasks: source.tasks.map((task, index) => ({
        ...task,
        work: {
          id: WorkItemId.make(
            `00000000-0000-4000-a000-${(index + 1).toString().padStart(12, "0")}`
          ),
          key: `WORK-${index + 1}`,
          mergeRule: { enabled: false, revision: 0 },
        },
      })),
    };
  }
  const views = new Map<string, TaskView>();
  let comments = COMMENTS;
  let created = 0;
  const replace = (task: Task) => {
    source = {
      ...source,
      tasks: replaceById(source.tasks, task.id, () => task),
    };
    return task;
  };
  const commentsOn = (itemId: ExternalId) =>
    source.tasks.some((task) => task.id === itemId && (task.comments ?? 0) > 0)
      ? (comments.get(itemId) ?? [])
      : [];
  const store = {
    read: () => source,
    write: (next: TaskSource) => {
      source = next;
    },
  };
  const activity = fixtureActivity();
  const agents = fixtureAgents(store);
  let beforeStart: BeforeFixtureStart | null = null;
  return {
    ...fixtureSurfacesBackend(),
    ...fixtureFields(store),
    ...agents,
    setBeforeStart: (next) => {
      beforeStart = next;
    },
    pickAgent: async (...args) => {
      if (args[3].mode === "start" && beforeStart !== null) {
        const reason = await beforeStart();
        if (reason !== null) {
          throw rejected(reason);
        }
      }
      return agents.pickAgent(...args);
    },
    fetchTodoActivity: (_conversationId, _fileId, itemId) =>
      reply(() => activity.read(itemId)),
    setMergeRule: (id, { enabled }) =>
      reply(() => {
        const task = source.tasks.find((entry) => entry.work?.id === id);
        if (!task?.work) {
          throw rejected("Work item not found.");
        }
        const saved = { enabled, revision: task.work.mergeRule.revision + 1 };
        replace({ ...task, work: { ...task.work, mergeRule: saved } });
        return saved;
      }),
    setArchived: (id, { archived }) =>
      reply(() => {
        const task = source.tasks.find((entry) => entry.work?.id === id);
        if (!task?.work) {
          throw rejected("Work item not found.");
        }
        replace({ ...task, work: { ...task.work, archived } });
        return { archived };
      }),
    fetchTasks: () => loadOutcome(scene, source),
    canAskSlack: () => scene.slackWrites,
    writeSlackListView: (write) =>
      reply(() => {
        const target = write.target;
        const viewId =
          target._tag === "Update" ? target.viewId : `View0DEV${created + 1}`;
        if (target._tag === "Create") {
          created += 1;
          source = {
            ...source,
            views: [...source.views, createdView(viewId, write, target.name)],
          };
        }
        source = withSavedShape(source, viewId, write);
        return viewId;
      }),
    fetchTaskView: (_conversationId, _fileId, viewId) =>
      reply(() => views.get(viewId) ?? scene.view),
    saveTaskView: (_conversationId, _fileId, viewId, next) =>
      reply(() => {
        views.set(viewId, next);
        return next;
      }),
    fetchTaskComments: (_conversationId, _fileId, itemId) =>
      scene.comments === "pending"
        ? pending()
        : reply(() => ({
            messages: commentsOn(itemId),
            members: TODO_SHEET_MEMBERS,
            hasMore: false,
            nextCursor: null,
          })),
    commentOnTask: (conversationId, _fileId, itemId, content) =>
      reply(() => {
        const thread = commentsOn(itemId);
        const message = taskComment(
          conversationId,
          `1793700001.${String(thread.length).padStart(6, "0")}`,
          "U0CHARLIE",
          TODO_SHEET_TODAY,
          content
        );
        comments = new Map(comments).set(itemId, [...thread, message]);
        return message;
      }),
    createTask: (_conversationId, _fileId, create) =>
      reply(() => {
        created += 1;
        const task: Task = {
          id: ExternalId.make(`Rec9${String(created).padStart(2, "0")}`),
          values: create.values,
          createdAt: TODO_SHEET_TODAY,
          createdBy: null,
          updatedAt: TODO_SHEET_TODAY,
          comments: 0,
          position: null,
          viewPositions: {},
        };
        source = { ...source, tasks: [...source.tasks, task] };
        return task;
      }),
    deleteTask: (_conversationId, _fileId, itemId) =>
      reply(() => {
        if (scene.failure === "save") {
          throw rejected("Slack didn't accept deleting this issue.");
        }
        source = {
          ...source,
          tasks: source.tasks.filter((entry) => entry.id !== itemId),
        };
      }),
    attachTaskFiles: (_conversationId, _fileId, itemId, attach) =>
      reply(() => {
        const current = source.tasks.find((entry) => entry.id === itemId);
        if (current === undefined) {
          throw rejected("That item is gone.");
        }
        return replace({
          ...current,
          values: {
            ...current.values,
            [attach.fieldId]: withAttachedFiles(
              source.fields.find((field) => field.id === attach.fieldId),
              current.values[attach.fieldId],
              attach.fileIds
            ),
          },
          updatedAt: new Date(),
        });
      }),
    updateTask: (_conversationId, _fileId, itemId, update) =>
      reply(() => {
        if (scene.failure === "save") {
          throw rejected("Slack didn't accept that value.");
        }
        const current = source.tasks.find((entry) => entry.id === itemId);
        if (current === undefined) {
          throw rejected("That item is gone.");
        }
        activity.record(current, update);
        window.dispatchEvent(
          new CustomEvent(TODO_SHEET_SAVED, { detail: update })
        );
        return replace({
          ...current,
          values: { ...current.values, [update.fieldId]: update.value },
          updatedAt: new Date(),
        });
      }),
  };
};
