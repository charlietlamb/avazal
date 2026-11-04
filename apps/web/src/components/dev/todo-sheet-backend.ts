import { ExternalId } from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import { plainText } from "@avazal/schema/chat-rich-text";
import type { Task, TaskSource, TaskView } from "@avazal/schema/tasks";
import type { SurfacesBackend } from "@/chat/surfaces-backend";
import { fixtureSurfacesBackend } from "@/components/dev/chat-surfaces-backend";
import { taskComment } from "@/components/dev/chat-task-comments-fixture";
import {
  doneTaskId,
  openTaskId,
  TODO_SHEET_CONVERSATION,
  TODO_SHEET_FIELDS,
  TODO_SHEET_FILE,
  TODO_SHEET_MEMBERS,
  TODO_SHEET_TODAY,
} from "@/components/dev/todo-sheet-fixture";
import type { TodoSheetScene } from "@/components/dev/todo-sheet-scenes";
import { ApiError } from "@/lib/api";

const LATENCY_MS = 120;
const REJECTED = 422;
const FAIL = /fail/i;

const later = <T>(value: () => T) =>
  new Promise<T>((resolve, reject) => {
    setTimeout(() => {
      try {
        resolve(value());
      } catch (error) {
        reject(error);
      }
    }, LATENCY_MS);
  });

const never = <T>() => new Promise<T>(() => undefined);

const at = (day: number, hour: number, minute: number) =>
  new Date(2026, 9 + Math.floor(day / 100), day % 100, hour, minute);

const paragraph = (text: string) => ({
  blocks: [
    { _tag: "Section" as const, inlines: [{ _tag: "Text" as const, text }] },
  ],
});

const COMMENTS: ReadonlyMap<string, readonly ChatMessage[]> = new Map([
  [
    openTaskId(1),
    [
      taskComment(
        TODO_SHEET_CONVERSATION,
        "1793700000.000101",
        "U0OWEN6",
        at(103, 10, 14),
        paragraph(
          "Credits went back to 0 on the 1st for Lumen and Craz. Both are annual prepaid, linked to a monthly Stripe price."
        )
      ),
      taskComment(
        TODO_SHEET_CONVERSATION,
        "1793700000.000102",
        "U0TANVIR5",
        at(103, 11, 2),
        paragraph("The reset job reads the Stripe interval. Fix is in review.")
      ),
    ],
  ],
  [
    doneTaskId(1),
    [
      taskComment(
        TODO_SHEET_CONVERSATION,
        "1793700000.000201",
        "U0CHARLIE",
        at(27, 16, 5),
        paragraph(
          "Moved the classifier to the smaller model. Costs are back to normal."
        )
      ),
    ],
  ],
]);

const rejected = (reason: string) =>
  new ApiError("lists", REJECTED, { _tag: "ChatRejected", reason });

export const todoSheetBackend = (scene: TodoSheetScene): SurfacesBackend => {
  let source: TaskSource = {
    ref: {
      _tag: "SlackList",
      conversationId: TODO_SHEET_CONVERSATION,
      fileId: TODO_SHEET_FILE,
    },
    title: "Todo",
    fields: TODO_SHEET_FIELDS,
    tasks: scene.tasks.map((task) =>
      scene.comments === "link"
        ? { ...task, comments: COMMENTS.get(task.id)?.length ?? 2 }
        : task
    ),
    members: TODO_SHEET_MEMBERS,
    link: {
      webUrl: "https://autumn.slack.com/lists/T0AUTUMN/F0TODOSHEET",
      appUrl: "slack://file?team=T0AUTUMN&id=F0TODOSHEET",
    },
    capabilities: {
      create: true,
      comments: scene.comments === "link" ? "link" : "native",
    },
  };
  let view: TaskView = scene.view;
  let comments = COMMENTS;
  let created = 0;
  const replace = (task: Task) => {
    source = {
      ...source,
      tasks: source.tasks.map((entry) => (entry.id === task.id ? task : entry)),
    };
    return task;
  };
  const commentsOn = (itemId: ExternalId) => comments.get(itemId) ?? [];
  return {
    ...fixtureSurfacesBackend(),
    fetchTasks: () => (scene.loading ? never() : later(() => source)),
    fetchTaskView: () => later(() => view),
    saveTaskView: (_conversationId, _fileId, next) =>
      later(() => {
        view = next;
        return view;
      }),
    fetchTaskComments: (_conversationId, _fileId, itemId) =>
      scene.comments === "pending"
        ? never()
        : later(() => ({
            messages: commentsOn(itemId),
            members: TODO_SHEET_MEMBERS,
            more: false,
          })),
    commentOnTask: (conversationId, _fileId, itemId, content) =>
      later(() => {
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
      later(() => {
        created += 1;
        const task: Task = {
          id: ExternalId.make(`Rec9${String(created).padStart(2, "0")}`),
          values: create.values,
          createdAt: TODO_SHEET_TODAY,
          createdBy: null,
          updatedAt: TODO_SHEET_TODAY,
          comments: 0,
        };
        source = { ...source, tasks: [...source.tasks, task] };
        return task;
      }),
    updateTask: (_conversationId, _fileId, itemId, update) =>
      later(() => {
        if (
          update.value._tag === "Text" &&
          FAIL.test(plainText(update.value.rich))
        ) {
          throw rejected("Slack didn't accept that value.");
        }
        const current = source.tasks.find((entry) => entry.id === itemId);
        if (current === undefined) {
          throw rejected("That item is gone.");
        }
        return replace({
          ...current,
          values: { ...current.values, [update.fieldId]: update.value },
          updatedAt: new Date(),
        });
      }),
  };
};
