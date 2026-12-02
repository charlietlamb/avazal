import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { FieldValue, Task, TaskSource } from "@avazal/schema/tasks/tasks";
import {
  progressValue,
  TODO_PROGRESS_FIELD,
} from "@avazal/schema/tasks/todo-progress";
import { MutationObserver, QueryClient } from "@tanstack/react-query";
import {
  taskCreateMutation,
  taskValueMutation,
} from "@/tasks/api/tasks-mutations";
import { type TaskSourceKey, tasksKey } from "@/tasks/api/tasks-queries";

const KEY: TaskSourceKey = {
  conversationId: ConversationId.make("chcv_conversation"),
  fileId: ExternalId.make("file"),
  workspaceId: null,
};

const text = (value: string): FieldValue => ({
  _tag: "Text",
  rich: {
    blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: value }] }],
  },
});

const task = (id: string, title: string): Task => ({
  id: ExternalId.make(id),
  values: { title: text(title) },
  createdAt: null,
  createdBy: null,
  updatedAt: null,
  comments: null,
  position: null,
  viewPositions: {},
});

const SOURCE: TaskSource = {
  ref: {
    _tag: "SlackList",
    conversationId: KEY.conversationId,
    fileId: KEY.fileId,
  },
  title: "List",
  fields: [],
  tasks: [task("a", "A"), task("b", "B")],
  members: [],
  link: null,
  capabilities: { create: true, comments: "none" },
  views: [],
  defaultView: null,
};

const deferred = () => {
  let reject: (error: Error) => void = () => undefined;
  const promise = new Promise<never>((_ok, fail) => {
    reject = fail;
  });
  return { promise, reject };
};

const IGNORE = () => undefined;

const titles = (client: QueryClient) =>
  Object.fromEntries(
    (client.getQueryData<TaskSource>(tasksKey(KEY))?.tasks ?? []).map((row) => [
      row.id,
      row.values.title,
    ])
  );

describe("task mutations", () => {
  test("a failed edit keeps another edit that already saved", async () => {
    const client = new QueryClient();
    client.setQueryData(tasksKey(KEY), SOURCE);
    const slow = deferred();
    const editA = new MutationObserver(
      client,
      taskValueMutation(client, KEY, () => slow.promise, IGNORE)
    ).mutate({
      itemId: ExternalId.make("a"),
      fieldId: "title",
      value: text("A2"),
    });
    await new MutationObserver(
      client,
      taskValueMutation(
        client,
        KEY,
        async (vars) => ({ ...task("b", "B2"), id: vars.itemId }),
        IGNORE
      )
    ).mutate({
      itemId: ExternalId.make("b"),
      fieldId: "title",
      value: text("B2"),
    });
    slow.reject(new Error("offline"));
    await editA.catch(() => undefined);
    expect(titles(client)).toEqual({ a: text("A"), b: text("B2") });
  });

  test("a failed progress clear restores the status without editing the checkbox", async () => {
    const client = new QueryClient();
    const blocked = { ...task("a", "A"), progress: "blocked" as const };
    client.setQueryData(tasksKey(KEY), { ...SOURCE, tasks: [blocked] });
    const row = () => client.getQueryData<TaskSource>(tasksKey(KEY))?.tasks[0];
    await new MutationObserver(
      client,
      taskValueMutation(
        client,
        KEY,
        (vars) => {
          expect(vars.value).toEqual({ _tag: "Empty" });
          expect(row()?.progress).toBeUndefined();
          expect(row()?.values).toEqual(blocked.values);
          return Promise.reject(new Error("offline"));
        },
        IGNORE
      )
    )
      .mutate({
        itemId: blocked.id,
        fieldId: TODO_PROGRESS_FIELD,
        value: progressValue(undefined),
      })
      .catch(() => undefined);
    expect(row()).toEqual(blocked);
  });

  test("a failed add removes only its draft row", async () => {
    const client = new QueryClient();
    client.setQueryData(tasksKey(KEY), SOURCE);
    const slow = deferred();
    const addFirst = new MutationObserver(
      client,
      taskCreateMutation(client, KEY, () => slow.promise)
    ).mutate({ draftId: ExternalId.make("draft-1"), values: {} });
    await new MutationObserver(
      client,
      taskCreateMutation(client, KEY, async () => task("c", "C"))
    ).mutate({ draftId: ExternalId.make("draft-2"), values: {} });
    slow.reject(new Error("offline"));
    await addFirst.catch(() => undefined);
    expect(Object.keys(titles(client))).toEqual(["a", "b", "c"]);
  });

  test("a failed edit reports its notice", async () => {
    const client = new QueryClient();
    client.setQueryData(tasksKey(KEY), SOURCE);
    const notices: string[] = [];
    await new MutationObserver(
      client,
      taskValueMutation(
        client,
        KEY,
        () => Promise.reject(new Error("offline")),
        (id, title) => notices.push(`${id} ${title}`)
      )
    )
      .mutate({
        itemId: ExternalId.make("a"),
        fieldId: "title",
        value: text("A2"),
      })
      .catch(() => undefined);
    expect(notices).toEqual(["task:a:title Couldn't save the item"]);
    expect(titles(client).a).toEqual(text("A"));
  });
});
