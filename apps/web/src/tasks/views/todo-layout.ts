import type { ExternalId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import { useStore } from "@/lib/storage/external-store";
import { storedStore } from "@/lib/storage/stored-schema";
import type { ViewTab } from "@/tasks/views/list-views";

export const TodoLayout = Schema.Literal("list", "table", "board");
export type TodoLayout = typeof TodoLayout.Type;

const todoLayouts = storedStore(
  "avazal:todo-layouts:v1",
  Schema.Record({ key: Schema.String, value: TodoLayout }),
  {}
);

const tabKey = (fileId: ExternalId, tabId: string) => `${fileId}:${tabId}`;

export const setTodoLayout = (
  fileId: ExternalId,
  layout: TodoLayout,
  tabId?: string
) =>
  todoLayouts.set({
    ...todoLayouts.get(),
    [tabId === undefined ? fileId : tabKey(fileId, tabId)]: layout,
  });

export const useTodoLayout = (fileId: ExternalId, tab: ViewTab): TodoLayout =>
  useStore(
    todoLayouts,
    (layouts) =>
      layouts[tabKey(fileId, tab.id)] ??
      (tab.slack?.kind === "board" ? "board" : (layouts[fileId] ?? "table"))
  );
