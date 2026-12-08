import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { TaskField, TaskSource } from "@avazal/schema/tasks/tasks";
import { TaskFieldId } from "@avazal/schema/tasks/tasks";
import { MutationObserver, QueryClient } from "@tanstack/react-query";
import { fieldSaveMutation } from "@/tasks/api/field-mutations";
import type { FieldSave } from "@/tasks/api/field-writes";
import { type TaskSourceKey, tasksKey } from "@/tasks/api/tasks-queries";

const KEY: TaskSourceKey = {
  conversationId: ConversationId.make("chcv_conversation"),
  fileId: ExternalId.make("file"),
  workspaceId: null,
};

const ESTIMATE: TaskField = {
  id: TaskFieldId.make("avz:6f1c2a4e-1b7d-4c55-9a51-0d1f9e3a0b11"),
  name: "Estimate",
  type: { _tag: "Number" },
  role: null,
  editable: true,
  system: false,
  origin: "avazal",
  sync: null,
  visibility: { byDefault: true, views: {} },
  manageable: true,
};

const SOURCE: TaskSource = {
  ref: {
    _tag: "SlackList",
    conversationId: KEY.conversationId,
    fileId: KEY.fileId,
  },
  title: "List",
  fields: [ESTIMATE],
  tasks: [],
  members: [],
  link: null,
  capabilities: { create: true, comments: "none" },
  views: [],
  defaultView: null,
};

const rename = (name: string): FieldSave => ({
  field: ESTIMATE,
  patch: { name },
  views: [],
});

const names = (client: QueryClient) =>
  client
    .getQueryData<TaskSource>(tasksKey(KEY))
    ?.fields.map((field) => field.name);

const deferred = () => {
  let reject: (error: Error) => void = () => undefined;
  const promise = new Promise<never>((_ok, fail) => {
    reject = fail;
  });
  return { promise, reject };
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("fieldSaveMutation", () => {
  test("a rename shows at once and a failed one rolls back and reports", async () => {
    const client = new QueryClient();
    client.setQueryData(tasksKey(KEY), SOURCE);
    const request = deferred();
    const failed: string[] = [];
    const save = new MutationObserver(
      client,
      fieldSaveMutation(
        client,
        KEY,
        () => request.promise,
        (vars) => failed.push(vars.patch.name ?? "")
      )
    )
      .mutate(rename("Points"))
      .catch(() => undefined);
    await settle();
    expect(names(client)).toEqual(["Points"]);
    request.reject(new Error("offline"));
    await save;
    expect(names(client)).toEqual(["Estimate"]);
    expect(failed).toEqual(["Points"]);
  });

  test("a failed save that a later save replaces keeps the later edit", async () => {
    const client = new QueryClient();
    client.setQueryData(tasksKey(KEY), SOURCE);
    const first = deferred();
    const failed: string[] = [];
    let calls = 0;
    const options = fieldSaveMutation(
      client,
      KEY,
      () => {
        calls += 1;
        return calls === 1
          ? first.promise
          : new Promise<TaskField>(() => undefined);
      },
      (vars) => failed.push(vars.patch.name ?? "")
    );
    const firstSave = new MutationObserver(client, options)
      .mutate(rename("Points"))
      .catch(() => undefined);
    new MutationObserver(client, options)
      .mutate(rename("Story points"))
      .catch(() => undefined);
    await settle();
    first.reject(new Error("offline"));
    await firstSave;
    expect(names(client)).toEqual(["Story points"]);
    expect(failed).toEqual([]);
  });
});
