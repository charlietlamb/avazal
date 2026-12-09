import { describe, expect, test } from "bun:test";
import type { Conversation } from "@avazal/schema/chat/chat";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { textSection } from "@avazal/schema/chat/messages/rich-text";
import type { TaskField } from "@avazal/schema/tasks/tasks";
import { TaskFieldId } from "@avazal/schema/tasks/tasks";
import type { GithubCandidate } from "@avazal/schema/tasks/work";
import {
  candidateLink,
  defaultList,
  draftValues,
  EMPTY_DRAFT,
  itemFields,
  messageTitle,
  pastedGithubLink,
  todoLists,
  withDraftValue,
} from "@/tasks/new-item/item-draft";

const field = (
  id: string,
  type: TaskField["type"],
  role: TaskField["role"] = null,
  editable = true
): TaskField => ({
  id: TaskFieldId.make(id),
  name: id,
  type,
  role,
  editable,
  system: false,
  origin: "source",
  sync: null,
});

const FIELDS: readonly TaskField[] = [
  field("title", { _tag: "Text" }, "title"),
  field("done", { _tag: "Checkbox" }, "done"),
  field("team", {
    _tag: "Choice",
    variant: "select",
    multi: false,
    options: [],
  }),
  field(
    "priority",
    { _tag: "Choice", variant: "priority", multi: false, options: [] },
    "priority"
  ),
  field("context", { _tag: "Text" }),
  field("due", { _tag: "Date" }, "due"),
  field("assignee", { _tag: "Person", multi: true }, "assignee"),
  field("message", { _tag: "Ref", accepts: "message" }),
  field("notes", { _tag: "Text" }),
  field("files", { _tag: "Ref" }, null, false),
  field("estimate", { _tag: "Number" }),
];

const text = (value: string) => ({
  _tag: "Text" as const,
  rich: textSection(value),
});

describe("new item fields", () => {
  test("role pills come first in role order, then the rest in table order", () => {
    const fields = itemFields(FIELDS);
    expect(fields.roles.map(({ id }) => id)).toEqual([
      TaskFieldId.make("assignee"),
      TaskFieldId.make("due"),
      TaskFieldId.make("priority"),
    ]);
    expect(fields.rest.map(({ id }) => id)).toEqual([TaskFieldId.make("team")]);
    expect(fields.context?.id).toBe(TaskFieldId.make("context"));
    expect(fields.message?.id).toBe(TaskFieldId.make("message"));
  });

  test("a list without a Context column has no context box", () => {
    const fields = itemFields(
      FIELDS.filter(
        (entry) => entry.type._tag !== "Text" || entry.role === "title"
      )
    );
    expect(fields.context).toBeUndefined();
  });

  test("read-only fields only show while the list loads", () => {
    const locked = FIELDS.map((entry) => ({ ...entry, editable: false }));
    expect(itemFields(locked).roles).toEqual([]);
    expect(itemFields(locked, true).roles).toHaveLength(3);
  });
});

describe("draft values", () => {
  test("no title, no item", () => {
    expect(draftValues({ ...EMPTY_DRAFT, title: "  " }, FIELDS)).toBeNull();
  });

  test("one create carries title, context, pills and the message", () => {
    const ref = {
      kind: "message" as const,
      url: "https://acme.slack.com/archives/C1/p1",
      label: null,
    };
    const draft = withDraftValue(
      { ...EMPTY_DRAFT, title: "Ship it", context: "Today", message: ref },
      "due",
      { _tag: "Date", date: "2026-11-24" }
    );
    expect(draftValues(draft, FIELDS)).toEqual({
      due: { _tag: "Date", date: "2026-11-24" },
      title: text("Ship it"),
      context: text("Today"),
      message: { _tag: "Refs", refs: [ref] },
    });
  });

  test("clearing a pill drops its value", () => {
    const set = withDraftValue(EMPTY_DRAFT, "due", {
      _tag: "Date",
      date: "2026-11-24",
    });
    expect(withDraftValue(set, "due", { _tag: "Empty" }).values).toEqual({});
  });
});

describe("GitHub links", () => {
  test("pasted pull requests and branches get short labels", () => {
    expect(pastedGithubLink(" https://github.com/acme/app/pull/482 ")).toEqual({
      kind: "pull",
      url: "https://github.com/acme/app/pull/482",
      label: "PR #482",
    });
    expect(
      pastedGithubLink("https://github.com/acme/app/tree/charlie%2Fvolume")
        ?.label
    ).toBe("charlie/volume");
    expect(pastedGithubLink("https://gitlab.com/acme/app/pull/1")).toBeNull();
  });

  test("candidates label pulls by number and branches by name", () => {
    const pull: GithubCandidate = {
      kind: "pull",
      repository: "acme/app",
      title: "Show volume tiers",
      number: 214,
      url: "https://github.com/acme/app/pull/214",
    };
    expect(candidateLink(pull).label).toBe("PR #214");
    expect(
      candidateLink({ ...pull, kind: "branch", number: null, title: "main" })
        .label
    ).toBe("main");
  });
});

describe("lists", () => {
  const conversation = (
    id: `chcv_${string}`,
    fileId: string | null
  ): Conversation =>
    ({
      id: ConversationId.make(id),
      tabs: [
        { kind: "canvas", label: "Notes", fileId: ExternalId.make("F0CANVAS") },
        ...(fileId === null
          ? []
          : [
              {
                kind: "list" as const,
                label: "Todo",
                fileId: ExternalId.make(fileId),
              },
            ]),
      ],
    }) as unknown as Conversation;
  const lists = todoLists([
    conversation("chcv_a", "F0A"),
    conversation("chcv_b", null),
    conversation("chcv_c", "F0C"),
  ]);

  test("only list tabs count", () => {
    expect(lists.map(({ fileId }) => String(fileId))).toEqual(["F0A", "F0C"]);
  });

  test("this conversation's list, then the last one used, then the first", () => {
    const last = {
      conversationId: ConversationId.make("chcv_c"),
      fileId: ExternalId.make("F0C"),
    };
    expect(
      defaultList(lists, ConversationId.make("chcv_a"), last)?.fileId
    ).toBe(ExternalId.make("F0A"));
    expect(
      defaultList(lists, ConversationId.make("chcv_b"), last)?.fileId
    ).toBe(ExternalId.make("F0C"));
    expect(
      defaultList(lists, ConversationId.make("chcv_b"), null)?.fileId
    ).toBe(ExternalId.make("F0A"));
    expect(defaultList([], ConversationId.make("chcv_b"), null)).toBeNull();
  });

  test("a message becomes its first non-empty line", () => {
    expect(messageTitle(textSection("\n  Sentry: TypeError  \nstack"))).toBe(
      "Sentry: TypeError"
    );
  });
});

test("message titles display emoji before saving a new Todo", () => {
  const title = messageTitle({
    blocks: [
      {
        _tag: "Section",
        inlines: [
          { _tag: "Text", text: "any new avazal features ppl want " },
          { _tag: "Emoji", name: "nerd_face" },
          { _tag: "Emoji", name: "wave", skinTone: 3 },
        ],
      },
    ],
  });
  expect(title).toBe("any new avazal features ppl want 🤓👋🏼");
  expect(draftValues({ ...EMPTY_DRAFT, title }, FIELDS)?.title).toEqual(
    text(title)
  );
});
