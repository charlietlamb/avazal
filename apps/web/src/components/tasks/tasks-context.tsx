import type { Conversation, Member } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type {
  FieldValue,
  Task,
  TaskField,
  TaskSource,
  TaskView,
} from "@avazal/schema/tasks/tasks";
import { MissingProvider } from "@avazal/ui/lib/missing-provider";
import {
  createContext,
  type ReactNode,
  use,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createListeners } from "@/lib/storage/external-store";
import type { FieldSave } from "@/tasks/api/field-writes";
import type { FieldSyncStart } from "@/tasks/api/slack-field-sync";
import type { AttachVars } from "@/tasks/api/tasks-mutations";
import type { FieldEdit, NewField } from "@/tasks/fields/todo-fields";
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
  readonly pane?: boolean;
}

export interface TasksContextValue {
  readonly addField: (field: NewField) => Promise<TaskField>;
  readonly adding: Task["values"] | null;
  readonly archive: (task: Task) => void;
  readonly attachFiles: (vars: AttachVars) => Promise<Task>;
  readonly cells: readonly TaskField[];
  readonly conversation: Conversation;
  readonly create: (values: Task["values"]) => Promise<Task>;
  readonly deleteField: (field: TaskField) => Promise<void>;
  readonly doneField: TaskField | undefined;
  readonly edit: (change: ViewEdit) => void;
  readonly editing: CellRef | null;
  readonly fieldEdit: FieldEdit | null;
  readonly follow: (itemId: ExternalId) => void;
  readonly nameOf: NameOf;
  readonly open: (itemId: ExternalId) => void;
  readonly people: readonly Member[];
  readonly pickAgent: (
    itemId: ExternalId,
    fieldId: string,
    value: FieldValue
  ) => void;
  readonly requestDelete: (task: Task, origin: HTMLElement | null) => void;
  readonly rows: readonly Task[];
  readonly save: (
    itemId: ExternalId,
    fieldId: string,
    value: FieldValue
  ) => void;
  readonly saveField: (save: FieldSave) => void;
  readonly selected: ExternalId | null;
  readonly setAdding: (prefill: Task["values"] | null) => void;
  readonly setEditing: (cell: CellRef | null) => void;
  readonly setFieldEdit: (edit: FieldEdit | null) => void;
  readonly slackView: SlackViewSave;
  readonly source: TaskSource;
  readonly syncField: (start: FieldSyncStart) => void;
  readonly tab: ViewTab;
  readonly tabs: readonly ViewTab[];
  readonly today: string;
  readonly toggleDone: (task: Task) => void;
  readonly view: TaskView;
}

type Value = TasksContextValue;
type Key = keyof Value;
type CallableKey = {
  [K in Key]: Value[K] extends (...args: never[]) => unknown ? K : never;
}[Key];

const actionsOf = (current: () => Value) =>
  ({
    addField: (...args) => current().addField(...args),
    archive: (...args) => current().archive(...args),
    attachFiles: (...args) => current().attachFiles(...args),
    create: (...args) => current().create(...args),
    deleteField: (...args) => current().deleteField(...args),
    requestDelete: (...args) => current().requestDelete(...args),
    edit: (...args) => current().edit(...args),
    follow: (...args) => current().follow(...args),
    open: (...args) => current().open(...args),
    pickAgent: (...args) => current().pickAgent(...args),
    save: (...args) => current().save(...args),
    saveField: (...args) => current().saveField(...args),
    setAdding: (...args) => current().setAdding(...args),
    setEditing: (...args) => current().setEditing(...args),
    setFieldEdit: (...args) => current().setFieldEdit(...args),
    syncField: (...args) => current().syncField(...args),
    toggleDone: (...args) => current().toggleDone(...args),
  }) satisfies Pick<Value, Exclude<CallableKey, "nameOf">>;

type Actions = ReturnType<typeof actionsOf>;
interface TasksStore {
  readonly actions: Partial<Value>;
  readonly get: () => Value;
  readonly latest: () => Value;
  readonly notify: () => void;
  readonly stage: (next: Value) => void;
  readonly subscribe: (listener: () => void) => () => void;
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

const settle = (before: Value, next: Value, actions: Actions): Value => {
  const kept = { ...before };
  const update = <K extends Key>(key: K) => {
    if (!(Object.hasOwn(actions, key) || shallowSame(before[key], next[key]))) {
      kept[key] = next[key];
      return true;
    }
    return false;
  };
  let changed = false;
  for (const key of Object.keys(next) as Key[]) {
    changed = update(key) || changed;
  }
  return changed ? kept : before;
};

const storeOf = (initial: Value): TasksStore => {
  const { notify, subscribe } = createListeners();
  let value = initial;
  let current = initial;
  const actions = actionsOf(() => current);
  return {
    actions,
    get: () => value,
    latest: () => current,
    notify,
    stage: (next) => {
      current = next;
      value = settle(value, next, actions);
    },
    subscribe,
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
  tasks.stage(value);
  useLayoutEffect(() => {
    tasks.notify();
  });
  return <TasksStoreContext value={tasks}>{children}</TasksStoreContext>;
}

const useTasksStore = () => {
  const tasks = use(TasksStoreContext);
  if (tasks === null) {
    throw new MissingProvider({
      provider: "TasksContext",
      message: "useTasks needs a TasksContext provider",
    });
  }
  return tasks;
};

export function useTasks<K extends Key>(...keys: readonly K[]): Pick<Value, K> {
  const { actions, get, subscribe } = useTasksStore();
  const last = useRef<Pick<Value, K> | null>(null);
  const read = (key: K) => actions[key] ?? get()[key];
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
  return useSyncExternalStore(subscribe, pick, pick);
}

export const useTasksSelect = <S,>(select: (value: Value) => S): S => {
  const { get, subscribe } = useTasksStore();
  const read = () => select(get());
  return useSyncExternalStore(subscribe, read, read);
};

export const useTasksLatest = () => useTasksStore().latest;
