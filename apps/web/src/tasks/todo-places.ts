import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { createStore } from "@/lib/storage/external-store";

export interface TodoPlace {
  readonly itemId: ExternalId | null;
  readonly scrollTop: number;
  readonly tabId: string | null;
}

export interface TodoReturn {
  readonly conversationId: ConversationId;
  readonly fileId: ExternalId;
  readonly label: string;
  readonly target: ConversationId;
}

export const todoPlaces = createStore<ReadonlyMap<string, TodoPlace>>(
  new Map()
);

export const rememberTodoPlace = (fileId: ExternalId, place: TodoPlace) =>
  todoPlaces.set(new Map(todoPlaces.get()).set(fileId, place));

export const chooseTodoTab = (fileId: ExternalId, tabId: string) =>
  rememberTodoPlace(fileId, {
    itemId: null,
    scrollTop: 0,
    ...todoPlaces.get().get(fileId),
    tabId,
  });

export const todoReturn = createStore<TodoReturn | null>(null);

export const createdTodo = createStore<{
  readonly fileId: ExternalId;
  readonly itemId: ExternalId;
} | null>(null);
