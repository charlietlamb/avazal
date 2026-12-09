import type { Conversation } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { TaskField, TaskSource } from "@avazal/schema/tasks/tasks";
import { TaskFieldId } from "@avazal/schema/tasks/tasks";
import { SKELETON_ROWS } from "@/components/tasks/cells/skeleton-cells";

const field = (
  id: string,
  name: string,
  type: TaskField["type"],
  role: TaskField["role"]
): TaskField => ({
  id: TaskFieldId.make(id),
  name,
  type,
  role,
  editable: false,
  system: false,
  origin: "source",
  sync: null,
});

const PLACEHOLDER_FIELDS = (title: string): readonly TaskField[] => [
  field("title", title, { _tag: "Text" }, "title"),
  field("done", "Done", { _tag: "Checkbox" }, "done"),
  field("assignee", "Assignee", { _tag: "Person", multi: true }, "assignee"),
  field("due", "Due date", { _tag: "Date" }, "due"),
  field(
    "priority",
    "Priority",
    { _tag: "Choice", variant: "priority", multi: false, options: [] },
    "priority"
  ),
  field("message", "Message", { _tag: "Ref", accepts: "message" }, null),
  field("context", "Context", { _tag: "Text" }, null),
];

export const placeholderSource = (
  conversation: Conversation,
  fileId: ExternalId
): TaskSource => {
  const title =
    conversation.tabs.find((tab) => tab.fileId === fileId)?.label ?? "List";
  return {
    ref: { _tag: "SlackList", conversationId: conversation.id, fileId },
    title,
    fields: PLACEHOLDER_FIELDS(title),
    tasks: Array.from({ length: SKELETON_ROWS }, (_, index) => ({
      id: ExternalId.make(`placeholder-${index}`),
      values: {},
      createdAt: null,
      createdBy: null,
      updatedAt: null,
      comments: null,
      position: null,
      viewPositions: {},
    })),
    members: [],
    link: null,
    capabilities: { create: false, comments: "none" },
    views: [],
    defaultView: null,
  };
};
