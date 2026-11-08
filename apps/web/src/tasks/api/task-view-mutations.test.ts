import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { DEFAULT_TASK_VIEW, type TaskView } from "@avazal/schema/tasks/tasks";
import {
  MutationObserver,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query";
import { taskViewMutation } from "@/tasks/api/task-view-mutations";
import { type TaskSourceKey, taskViewKey } from "@/tasks/api/tasks-queries";

const KEY: TaskSourceKey = {
  conversationId: ConversationId.make("chcv_conversation"),
  fileId: ExternalId.make("file"),
  workspaceId: null,
};

const SORTED: TaskView = {
  ...DEFAULT_TASK_VIEW,
  hidden: ["status"],
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const deferred = <T>() => {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((ok) => {
    resolve = ok;
  });
  return { promise, resolve };
};

describe("taskViewMutation", () => {
  test("a failed save restores the view the server still has", async () => {
    const client = new QueryClient();
    client.setQueryData(taskViewKey(KEY, "@open"), DEFAULT_TASK_VIEW);
    const failed: TaskView[] = [];
    const options = taskViewMutation(
      client,
      KEY,
      "@open",
      () => Promise.reject(new Error("offline")),
      (view) => failed.push(view)
    );
    await new MutationObserver(client, options)
      .mutate(SORTED)
      .catch(() => undefined);
    expect(client.getQueryData(taskViewKey(KEY, "@open"))).toEqual(
      DEFAULT_TASK_VIEW
    );
    expect(failed).toEqual([SORTED]);
  });

  test("a failed save that a later save replaces is not reported", async () => {
    const client = new QueryClient();
    const failed: TaskView[] = [];
    const first = deferred<void>();
    let calls = 0;
    const options = taskViewMutation(
      client,
      KEY,
      "@open",
      async () => {
        calls += 1;
        if (calls === 1) {
          await first.promise;
          throw new Error("offline");
        }
      },
      (view) => failed.push(view)
    );
    const firstSave = new MutationObserver(client, options)
      .mutate(SORTED)
      .catch(() => undefined);
    const secondSave = new MutationObserver(client, options).mutate(
      DEFAULT_TASK_VIEW
    );
    await settle();
    first.resolve();
    await Promise.all([firstSave, secondSave]);
    expect(failed).toEqual([]);
  });

  test("an edit is not overwritten by a first load still in flight", async () => {
    const client = new QueryClient();
    const load = deferred<TaskView>();
    const observer = new QueryObserver(client, {
      queryKey: taskViewKey(KEY, "@open"),
      queryFn: () => load.promise,
      staleTime: Number.POSITIVE_INFINITY,
    });
    const unsubscribe = observer.subscribe(() => undefined);
    const options = taskViewMutation(
      client,
      KEY,
      "@open",
      () => new Promise(() => undefined),
      () => undefined
    );
    new MutationObserver(client, options).mutate(SORTED).catch(() => undefined);
    await settle();
    load.resolve(DEFAULT_TASK_VIEW);
    await settle();
    expect(client.getQueryData(taskViewKey(KEY, "@open"))).toEqual(SORTED);
    unsubscribe();
  });

  test("saves run one at a time in the order they were made", async () => {
    const client = new QueryClient();
    const saved: TaskView[] = [];
    const first = deferred<void>();
    let calls = 0;
    const options = taskViewMutation(
      client,
      KEY,
      "@open",
      async (view) => {
        calls += 1;
        if (calls === 1) {
          await first.promise;
        }
        saved.push(view);
      },
      () => undefined
    );
    const firstSave = new MutationObserver(client, options).mutate(SORTED);
    const secondSave = new MutationObserver(client, options).mutate(
      DEFAULT_TASK_VIEW
    );
    await settle();
    first.resolve();
    await Promise.all([firstSave, secondSave]);
    expect(saved).toEqual([SORTED, DEFAULT_TASK_VIEW]);
  });
});
