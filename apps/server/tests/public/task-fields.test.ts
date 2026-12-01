import { describe, expect, test } from "bun:test";
import {
  linearFields,
  linearTask,
} from "@avazal/linear/tasks/linear-task-source";
import type { LinearIssue, LinearTeam } from "@avazal/schema/linear/linear";
import { Effect } from "effect";
import { objectRefOf } from "../../src/public/links/object-ref";
import {
  externalIdOf,
  publicTask,
  updatesFor,
  valuesOf,
} from "../../src/public/tasks/fields";
import type { ListInfo } from "../../src/public/tasks/model";

const team = {
  id: "team-1",
  key: "ENG",
  name: "Engineering",
  states: [
    { id: "s-todo", name: "Todo", type: "unstarted", color: "#000" },
    { id: "s-done", name: "Done", type: "completed", color: "#0f0" },
  ],
  labels: [{ id: "l-bug", name: "Bug", color: "#f00" }],
  members: [{ id: "u-1", name: "Maya", avatarUrl: null }],
} as unknown as LinearTeam;

const issue = {
  id: "11111111-1111-4111-8111-111111111111",
  identifier: "ENG-1",
  url: "https://linear.app/acme/issue/ENG-1",
  title: "Export hangs",
  description: "It **hangs**",
  priority: 2,
  state: team.states[0],
  assignee: { id: "u-1", name: "Maya", avatarUrl: null },
  dueDate: "2030-01-01",
  labels: [{ id: "l-bug", name: "Bug", color: "#f00" }],
  team: { id: "team-1", key: "ENG", name: "Engineering" },
  createdAt: new Date(0),
  updatedAt: new Date(1000),
} as unknown as LinearIssue;

const list: ListInfo = {
  id: "linear:team:team-1",
  url: null,
  source: "linear",
  title: "Engineering",
  fields: linearFields([team]),
  members: [{ id: "u-1", name: "Maya" }],
};

const row = { id: "ENG-1", url: issue.url, list, task: linearTask(issue) };

const run = <A, E>(effect: Effect.Effect<A, E>) =>
  Effect.runPromise(Effect.either(effect));

describe("task common fields", () => {
  test("a Linear issue reads through field roles", () => {
    expect(publicTask(row)).toMatchObject({
      id: "ENG-1",
      url: issue.url,
      source: "linear",
      list: "linear:team:team-1",
      title: "Export hangs",
      done: false,
      status: "Todo",
      priority: "High",
      assignees: [{ id: "u-1", name: "Maya" }],
      due: "2030-01-01",
      description: "It **hangs**",
      labels: ["Bug"],
    });
  });

  test("done moves a status-only list to its done status", async () => {
    const result = await run(updatesFor(list.fields, { done: true }));
    expect(result).toMatchObject({
      right: [
        { fieldId: "status", value: { _tag: "Choices", ids: ["s-done"] } },
      ],
    });
  });

  test("status, priority, assignees and labels resolve names to ids", async () => {
    const result = await run(
      updatesFor(list.fields, {
        status: "done",
        priority: "urgent",
        assignees: ["chws_x@u-1"],
        labels: ["Bug"],
        due: null,
      })
    );
    const values: unknown = result._tag === "Right" && valuesOf(result.right);
    expect(values).toEqual({
      status: { _tag: "Choices", ids: ["s-done"] },
      priority: { _tag: "Choices", ids: ["1"] },
      assignee: { _tag: "People", ids: ["u-1"] },
      labels: { _tag: "Choices", ids: ["l-bug"] },
    });
  });

  test("a field the list lacks is Unsupported and names what it supports", async () => {
    const result = await run(
      updatesFor(
        list.fields.filter(({ role }) => role !== "due"),
        { due: "2030-02-02" }
      )
    );
    expect(result._tag === "Left" && result.left._tag).toBe("Unsupported");
    expect(result._tag === "Left" && result.left.message).toContain(
      "supports: title, done, status"
    );
  });

  test("an unknown option is Unsupported and lists the options", async () => {
    const result = await run(updatesFor(list.fields, { status: "Blocked" }));
    expect(result._tag === "Left" && result.left.message).toContain(
      "Todo, Done"
    );
  });

  test("member ids keep only the external id", () => {
    expect(externalIdOf("chws_abc@U123")).toBe("U123");
    expect(externalIdOf("U123")).toBe("U123");
  });
});

describe("link targets", () => {
  test("ids and links become the ambient store's object refs", async () => {
    expect(await run(objectRefOf("chcv_a@1.0001"))).toMatchObject({
      right: { _tag: "ChatRef", conversation: "chcv_a", message: "1.0001" },
    });
    expect(await run(objectRefOf("chcv_a/F1/Rec1"))).toMatchObject({
      right: { _tag: "ChatList", fileId: "F1", item: "Rec1" },
    });
    expect(
      await run(objectRefOf("https://linear.app/acme/issue/ENG-412"))
    ).toMatchObject({
      right: { _tag: "LinearIssue", workspace: "acme", identifier: "ENG-412" },
    });
  });

  test("something that isn't linkable is rejected", async () => {
    const result = await run(objectRefOf("chws_x@U1"));
    expect(result._tag === "Left" && result.left._tag).toBe("EffectRejected");
  });
});
