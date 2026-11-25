import { expect, test } from "bun:test";
import { LinearFake } from "@avazal/fakes/linear/linear-fake";
import { FAKE_LINEAR_USERS } from "@avazal/fakes/linear/linear-fake-state";
import { ExternalId } from "@avazal/schema/chat/ids";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import { LINEAR_FIELD } from "@avazal/schema/linear/linear-tasks";
import { EMPTY_VALUE } from "@avazal/schema/tasks/tasks";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option, Redacted } from "effect";
import { LinearProvider } from "../src/linear-provider";
import { linearTaskComments } from "../src/tasks/linear-task-comments";
import {
  linearCreate,
  linearEdit,
  linearTaskSource,
} from "../src/tasks/linear-task-source";
import { LinearTestLayer } from "./linear-test-layer";

const text = (value: string) =>
  ({ _tag: "Text", rich: plainRichText(value) }) as const;

it.layer(LinearTestLayer)("Linear task source", (it) => {
  it.effect("maps a team's issues, states, labels and members", () =>
    Effect.gen(function* () {
      const fake = yield* LinearFake;
      const provider = yield* LinearProvider;
      const token = Redacted.make(fake.grantToken());
      const { identifier } = fake.addIssue({
        title: "Map me",
        assignee: FAKE_LINEAR_USERS.bob,
      });
      const teams = yield* provider.teams(token);
      const team = teams[0];
      if (team === undefined) {
        return yield* Effect.die("no team");
      }
      const { issues } = yield* provider.issues(token, {
        _tag: "Keys",
        keys: [identifier],
      });
      const source = linearTaskSource({
        workspace: fake.workspace,
        ref: { _tag: "LinearTeam", teamId: team.id },
        title: team.name,
        teams,
        issues,
        truncated: false,
      });
      const status = source.fields.find(({ role }) => role === "status");
      expect(
        status?.type._tag === "Choice" &&
          status.type.options.map(({ label, group }) => [label, group])
      ).toEqual([
        ["Backlog", "backlog"],
        ["Todo", "todo"],
        ["In Progress", "doing"],
        ["Done", "done"],
        ["Canceled", "canceled"],
      ]);
      expect(source.members.map(({ name }) => name).sort()).toEqual([
        "Alice",
        "Bob",
      ]);
      expect(source.link?.webUrl).toBe(
        `https://linear.app/${fake.workspace.urlKey}/team/ENG/all`
      );
      expect(source.tasks[0]?.values).toMatchObject({
        [LINEAR_FIELD.title]: text("Map me"),
        [LINEAR_FIELD.identifier]: text(identifier),
        [LINEAR_FIELD.assignee]: {
          _tag: "People",
          ids: [FAKE_LINEAR_USERS.bob.id],
        },
        [LINEAR_FIELD.due]: EMPTY_VALUE,
      });
    })
  );
});

test("turns task edits into Linear updates and refuses the rest", () => {
  const edit = (fieldId: string, value: Parameters<typeof linearEdit>[1]) =>
    Option.getOrNull(linearEdit(fieldId, value));
  expect(edit(LINEAR_FIELD.title, text("  New  "))).toEqual({ title: "New" });
  expect(edit(LINEAR_FIELD.title, EMPTY_VALUE)).toBeNull();
  expect(edit(LINEAR_FIELD.priority, { _tag: "Choices", ids: ["2"] })).toEqual({
    priority: 2,
  });
  expect(edit(LINEAR_FIELD.priority, { _tag: "Choices", ids: ["9"] })).toBe(
    null
  );
  expect(edit(LINEAR_FIELD.priority, EMPTY_VALUE)).toEqual({ priority: 0 });
  expect(edit(LINEAR_FIELD.assignee, EMPTY_VALUE)).toEqual({
    assigneeId: null,
  });
  expect(edit(LINEAR_FIELD.due, { _tag: "Date", date: "2026-12-01" })).toEqual({
    dueDate: "2026-12-01",
  });
  expect(edit(LINEAR_FIELD.labels, EMPTY_VALUE)).toEqual({ labelIds: [] });
  expect(edit(LINEAR_FIELD.identifier, text("ENG-1"))).toBeNull();
  expect(
    Option.getOrNull(
      linearCreate("team-1", {
        [LINEAR_FIELD.title]: text("Created"),
        [LINEAR_FIELD.due]: EMPTY_VALUE,
      })
    )
  ).toEqual({ teamId: "team-1", title: "Created" });
  expect(
    Option.isNone(linearCreate("team-1", { [LINEAR_FIELD.due]: EMPTY_VALUE }))
  ).toBe(true);
});

test("orders comments oldest first and credits Avazal posts to the app", () => {
  const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 0, minute));
  const { messages, members, hasMore } = linearTaskComments(
    "chws_linear_x" as never,
    "issue-1",
    {
      comments: [
        {
          id: "c2",
          body: "Second",
          createdAt: at(2),
          author: {
            userId: null,
            name: "Dana",
            avatarUrl: null,
            via: "Avazal",
          },
        },
        {
          id: "c1",
          body: "First",
          createdAt: at(1),
          author: { userId: "u1", name: "Alice", avatarUrl: null, via: null },
        },
      ],
      nextCursor: null,
    }
  );
  expect(messages.map(({ author }) => author)).toMatchObject([
    { _tag: "Member", memberId: ExternalId.make("u1") },
    { _tag: "App", name: "Dana" },
  ]);
  expect(members.map(({ name }) => name)).toEqual(["Alice"]);
  expect(hasMore).toBe(false);
});
