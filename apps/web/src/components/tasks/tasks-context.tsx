import type { Conversation, Member } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type {
  FieldValue,
  Task,
  TaskField,
  TaskSource,
  TaskView,
} from "@avazal/schema/tasks/tasks";
import {
  createContext,
  type ReactNode,
  use,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createStore, type ExternalStore } from "@/lib/storage/external-store";
import type { NameOf } from "@/tasks/filters/field-keys";
import type { ViewTab } from "@/tasks/views/list-views";
import type { ViewEdit } from "@/tasks/views/view-edits";

interface SlackViewSave {
  readonly changed: boolean;
  readonly discard: () => void;
  readonly saveAsNew: (name: string) => void;
  readonly saveToTab: (() => void) | null;
  readonly saving: boolean;
  readonly writable: boolean;
}

export interface CellRef {
  readonly fieldId: string;
  readonly itemId: ExternalId;
}

export interface TasksContextValue {
  readonly adding: Task["values"] | null;
  readonly cells: readonly TaskField[];
  readonly conversation: Conversation;
  readonly create: (values: Task["values"]) => Promise<Task>;
  readonly doneField: TaskField | undefined;
  readonly edit: (change: ViewEdit) => void;
  readonly editing: CellRef | null;
  readonly nameOf: NameOf;
  readonly open: (itemId: ExternalId) => void;
  readonly people: readonly Member[];
  readonly rows: readonly Task[];
  readonly save: (
    itemId: ExternalId,
    fieldId: string,
    value: FieldValue
  ) => void;
  readonly selected: ExternalId | null;
  readonly setAdding: (prefill: Task["values"] | null) => void;
  readonly setEditing: (cell: CellRef | null) => void;
  readonly slackView: SlackViewSave;
  readonly source: TaskSource;
  readonly tab: ViewTab;
  readonly today: string;
  readonly toggleDone: (task: Task) => void;
  readonly view: TaskView;
}

type Value = TasksContextValue;
type Key = keyof Value;
type Action = (...args: never[]) => unknown;

const ACTIONS: ReadonlySet<Key> = new Set<Key>([
  "create",
  "edit",
  "open",
  "save",
  "setAdding",
  "setEditing",
  "toggleDone",
]);

interface TasksStore {
  readonly actions: Partial<Record<Key, Action>>;
  readonly latest: () => Value;
  readonly publish: (next: Value) => void;
  readonly store: ExternalStore<Value>;
}

const sameEntries = (left: object, right: object) => {
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => Object.is(left[key as never], right[key as never]))
  );
};

const shallowSame = (left: unknown, right: unknown) =>
  Object.is(left, right) ||
  (typeof left === "object" &&
    typeof right === "object" &&
    left !== null &&
    right !== null &&
    Array.isArray(left) === Array.isArray(right) &&
    sameEntries(left, right));

const settle = (before: Value, next: Value): Value => {
  const keys = Object.keys(next) as Key[];
  const kept = Object.fromEntries(
    keys.map((key) => [
      key,
      ACTIONS.has(key) || shallowSame(before[key], next[key])
        ? before[key]
        : next[key],
    ])
  ) as unknown as Value;
  return keys.every((key) => kept[key] === before[key]) ? before : kept;
};

const storeOf = (value: Value): TasksStore => {
  const store = createStore(value);
  let current = value;
  const actions = Object.fromEntries(
    [...ACTIONS].map((key) => [
      key,
      (...args: never[]) => (current[key] as Action)(...args),
    ])
  );
  return {
    actions,
    latest: () => current,
    publish: (next) => {
      current = next;
      store.set(settle(store.get(), next));
    },
    store,
  };
};

const TasksStoreContext = createContext<TasksStore | null>(null);

export function TasksContext({
  children,
  value,
}: {
  readonly children: ReactNode;
  readonly value: Value;
}) {
  const [tasks] = useState(() => storeOf(value));
  useLayoutEffect(() => {
    tasks.publish(value);
  });
  return <TasksStoreContext value={tasks}>{children}</TasksStoreContext>;
}

const useTasksStore = () => {
  const tasks = use(TasksStoreContext);
  if (tasks === null) {
    throw new Error("useTasks needs a TasksContext provider");
  }
  return tasks;
};

export function useTasks<K extends Key>(...keys: readonly K[]): Pick<Value, K> {
  const { actions, store } = useTasksStore();
  const last = useRef<Pick<Value, K> | null>(null);
  const read = (key: K) =>
    (ACTIONS.has(key) ? actions[key] : store.get()[key]) as Value[K];
  const pick = () => {
    const previous = last.current;
    if (previous !== null && keys.every((key) => previous[key] === read(key))) {
      return previous;
    }
    const next = Object.fromEntries(
      keys.map((key) => [key, read(key)])
    ) as Pick<Value, K>;
    last.current = next;
    return next;
  };
  return useSyncExternalStore(store.subscribe, pick, pick);
}

export const useTasksSelect = <S,>(select: (value: Value) => S): S => {
  const { store } = useTasksStore();
  const read = () => select(store.get());
  return useSyncExternalStore(store.subscribe, read, read);
};

export const useTasksLatest = () => useTasksStore().latest;
