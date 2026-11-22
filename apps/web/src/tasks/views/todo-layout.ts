import type { ExternalId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import { useStore } from "@/lib/storage/external-store";
import { storedStore } from "@/lib/storage/stored-schema";

export const TodoLayout = Schema.Literal("list", "table");
export type TodoLayout = typeof TodoLayout.Type;

const todoLayouts = storedStore(
  "avazal:todo-layouts:v1",
  Schema.Record({ key: Schema.String, value: TodoLayout }),
  {}
);

export const setTodoLayout = (fileId: ExternalId, layout: TodoLayout) =>
  todoLayouts.set({ ...todoLayouts.get(), [fileId]: layout });

export const useTodoLayout = (fileId: ExternalId): TodoLayout =>
  useStore(todoLayouts, (layouts) => layouts[fileId] ?? "table");
