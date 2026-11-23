import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { Task, TaskSource } from "@avazal/schema/tasks/tasks";
import { MutationObserver, QueryClient } from "@tanstack/react-query";
import { taskDeleteMutation } from "@/tasks/api/task-delete-mutation";
import {
  type TaskSourceKey,
  taskCommentsKey,
  tasksKey,
} from "@/tasks/api/tasks-queries";

const KEY: TaskSourceKey = {
  conversationId: ConversationId.make("chcv_delete"),
  fileId: ExternalId.make("file"),
  workspaceId: null,
};
const A = ExternalId.make("a");
const B = ExternalId.make("b");
const task = (id: ExternalId): Task => ({
  id,
  values: {},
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
  title: "Issues",
  fields: [],
  tasks: [task(A), task(B)],
  members: [],
  link: null,
  capabilities: { create: true, comments: "none" },
  views: [],
  defaultView: null,
};
const setup = () => {
  const client = new QueryClient();
  client.setQueryData(tasksKey(KEY), SOURCE);
  client.setQueryData(taskCommentsKey(KEY, A), { pages: ["a"] });
  client.setQueryData(taskCommentsKey(KEY, B), { pages: ["b"] });
  return client;
};
const ids = (client: QueryClient) =>
  client.getQueryData<TaskSource>(tasksKey(KEY))?.tasks.map((row) => row.id);

describe("task deletion", () => {
  test("keeps issue and comments while pending, removes only confirmed issue and its comments", async () => {
    const client = setup();
    let complete: () => void = () => undefined;
    const pending = new Promise<void>((resolve) => {
      complete = resolve;
    });
    const observer = new MutationObserver(
      client,
      taskDeleteMutation(client, KEY, () => pending)
    );
    const result = observer.mutate(A);
    expect(ids(client)).toEqual([A, B]);
    expect(client.getQueryData(taskCommentsKey(KEY, A))).toBeDefined();
    complete();
    await result;
    expect(ids(client)).toEqual([B]);
    expect(client.getQueryData(taskCommentsKey(KEY, A))).toBeUndefined();
    expect(client.getQueryData(taskCommentsKey(KEY, B))).toEqual({
      pages: ["b"],
    });
    client.clear();
  });

  test("failure preserves issue, comments, and unrelated list state", async () => {
    const client = setup();
    const failure = new Error("Not authorized");
    const observer = new MutationObserver(
      client,
      taskDeleteMutation(client, KEY, () => Promise.reject(failure))
    );
    await expect(observer.mutate(A)).rejects.toBe(failure);
    expect(client.getQueryData(tasksKey(KEY))).toEqual(SOURCE);
    expect(client.getQueryData(taskCommentsKey(KEY, A))).toEqual({
      pages: ["a"],
    });
    client.clear();
  });

  test("cancels stale list reads before removing a confirmed issue", async () => {
    const client = setup();
    let finish: (value: TaskSource) => void = () => undefined;
    const stale = new Promise<TaskSource>((resolve) => {
      finish = resolve;
    });
    const read = client.fetchQuery({
      queryKey: tasksKey(KEY),
      queryFn: () => stale,
    });
    const observer = new MutationObserver(
      client,
      taskDeleteMutation(client, KEY, () => Promise.resolve())
    );
    const readResult = read.catch(() => undefined);
    await observer.mutate(A);
    finish(SOURCE);
    await readResult;
    expect(ids(client)).toEqual([B]);
    client.clear();
  });
});
