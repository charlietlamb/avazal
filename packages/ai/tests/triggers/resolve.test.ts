import { describe, expect, test } from "bun:test";
import type { Described } from "@avazal/schema/ambient/triggers/describe";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import {
  type MessageWhen,
  type ReportRoute,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import { toConversationId } from "@avazal/schema/chat/ids";
import { Effect, Either, Option } from "effect";
import { triggerDescribeCases } from "../../evals/suites/trigger-describe";
import { EVAL_DIRECTORY } from "../../evals/trigger-describe/directory";
import { expectedFields } from "../../evals/trigger-describe/expected";
import { describeCurrent } from "../../src/domain/triggers/describe-current";
import { findNamed, pickNamed } from "../../src/domain/triggers/pick-named";
import { resolveAgent } from "../../src/domain/triggers/resolve-agent";
import { resolveDescribed } from "../../src/domain/triggers/resolve-draft";
import { guardPosts } from "../../src/domain/triggers/route-checks";

const { keys } = EVAL_DIRECTORY;

const chip = (name: string) => ({ id: `id_${name}`, name });

describe("findNamed", () => {
  const entries = [chip("support"), chip("support-eu"), chip("eng")];

  test("an exact name wins over longer names that contain it", () => {
    expect(findNamed(entries, "#Support").map(({ name }) => name)).toEqual([
      "support",
    ]);
  });

  test("with no exact name, every name that contains the word matches", () => {
    expect(findNamed(entries, "sup").map(({ name }) => name)).toEqual([
      "support",
      "support-eu",
    ]);
  });

  test("an id matches exactly", () => {
    expect(findNamed(entries, "id_eng")).toEqual([chip("eng")]);
  });
});

describe("pickNamed", () => {
  const entries = [chip("billing-eu"), chip("billing-us")];
  const pick = (word: string) =>
    pickNamed("channel", ({ name }) => `#${name}`, entries, word);

  test("DS-03: more than one match is a Clarify with every choice", () => {
    expect(pick("billing")).toEqual(
      Either.left({
        _tag: "Clarify",
        question: 'Which channel did you mean by "billing"?',
        choices: ["#billing-eu", "#billing-us"],
      })
    );
  });

  test("no match is a Clarify, never a guess", () => {
    expect(Either.isLeft(pick("sales"))).toBe(true);
  });

  test("one match is the entry", () => {
    expect(pick("billing-eu")).toEqual(Either.right(entries[0]));
  });
});

describe("resolveAgent", () => {
  const credential = (word: string | undefined) =>
    Either.getOrUndefined(
      Either.map(resolveAgent(word, keys), (agent) =>
        agent._tag === "Avazal" ? "Avazal" : agent.connectionId
      )
    );

  test("no agent named picks the first usable key while Avazal can't run triggers", () => {
    expect(credential(undefined)).toBe("acred_capy");
  });

  test("naming Avazal asks which agent instead of a rule that can't save", () => {
    expect(resolveAgent(" avazal ", keys)).toEqual(
      Either.left({
        _tag: "Clarify",
        question: "Avazal can't run triggers yet. Which agent should run it?",
        choices: [
          "Capy ••••capy",
          "Claude Code ••••aude",
          "Codex ••••_one",
          "Codex ••••_two",
        ],
      })
    );
  });

  test("with no usable key it says to connect one", () => {
    const broken = keys.map((key) => ({ ...key, status: "broken" as const }));
    expect(resolveAgent(undefined, broken)).toMatchObject(
      Either.left({ choices: [] })
    );
  });

  test("a connected agent resolves by its name", () => {
    expect(credential("Claude")).toBe("acred_claude");
    expect(credential("capy")).toBe("acred_capy");
  });

  test("an agent with no key is a Clarify", () => {
    expect(credential("Devin")).toBeUndefined();
  });

  test("a broken key is not offered", () => {
    const broken = keys.map((key) => ({ ...key, status: "broken" as const }));
    expect(Either.isLeft(resolveAgent("Claude", broken))).toBe(true);
  });
});

describe("exclusions and strictness", () => {
  const resolve = (
    described: Parameters<typeof resolveDescribed>[0],
    text: string,
    refs: Parameters<typeof resolveDescribed>[1]["refs"] = []
  ) =>
    Either.getOrThrow(
      resolveDescribed(described, {
        text,
        refs,
        scope: "personal",
        current: Option.none(),
        directory: EVAL_DIRECTORY,
      })
    ).draft;

  test("except a channel and not from a person become is-not conditions", () => {
    const draft = resolve(
      {
        when: {
          kind: "message",
          notIn: ["general"],
          notFrom: ["Priya"],
          every: true,
        },
        routes: [{ _tag: "Me" }],
      },
      "Message me everything, except #general and not from Priya"
    );
    expect(draft.when).toEqual(
      whenOf({
        _tag: "Message",
        events: ANY,
        conditions: [
          { fieldId: "where", op: { _tag: "IsNot", values: ["chcv_general"] } },
          {
            fieldId: "from",
            op: { _tag: "IsNot", values: ["member:UPRIYA"] },
          },
        ],
      })
    );
  });

  test("a picked channel after except is excluded, never watched", () => {
    const text = "Tell me about bugs anywhere except #general";
    const draft = resolve(
      { when: { kind: "message", notIn: ["general"] }, routes: [] },
      text,
      [
        {
          kind: "channel",
          id: "chcv_general",
          label: "general",
          start: text.indexOf("#general"),
          end: text.length,
        },
      ]
    );
    expect(draft.when).toEqual(
      whenOf(
        {
          _tag: "Message",
          events: ANY,
          conditions: [
            {
              fieldId: "where",
              op: { _tag: "IsNot", values: ["chcv_general"] },
            },
          ],
        },
        true
      )
    );
  });

  test("be strict sets the rule's sensitivity and survives an edit", () => {
    const text = "Be strict: tell me when #support reports an outage";
    const draft = resolve(
      {
        when: { kind: "message", where: ["support"] },
        routes: [{ _tag: "Me" }],
        sensitivity: "strict",
      },
      text
    );
    expect(draft.sensitivity).toBe("strict");
    expect(describeCurrent(draft, EVAL_DIRECTORY).sensitivity).toBe("strict");
  });

  test("exclusions survive describing the rule again", () => {
    const draft = resolve(
      {
        when: { kind: "message", notIn: ["general"], notFrom: ["Acme"] },
        routes: [],
      },
      "Anything urgent, but not in #general or from Acme"
    );
    expect(describeCurrent(draft, EVAL_DIRECTORY).when).toMatchObject({
      notIn: ["general"],
      notFrom: ["Acme"],
    });
  });
});

describe("guardPosts", () => {
  const post: readonly ReportRoute[] = [
    {
      _tag: "Channel",
      conversationId: toConversationId("chcv_eng"),
      mode: "post",
    },
  ];

  test("DS-02: a post route without the word post becomes a draft", () => {
    const guarded = guardPosts("reply to them", Option.none(), post);
    expect(guarded.downgraded).toBe(true);
    expect(guarded.routes).toEqual([
      {
        _tag: "Channel",
        conversationId: toConversationId("chcv_eng"),
        mode: "draft",
      },
    ]);
  });

  test("announce and publish count as saying post", () => {
    expect(guardPosts("announce it", Option.none(), post).downgraded).toBe(
      false
    );
  });

  test("a route the current rule already posts to stays a post", async () => {
    const current = await Effect.runPromise(triggerDescribeCases).then(
      (cases) => cases.find(({ id }) => id === "tv-7")
    );
    const draft =
      current === undefined ? Option.none() : expectedFields(current);
    expect(
      guardPosts(
        "rename it",
        Option.map(draft, (fields) => fields.draft),
        post
      ).downgraded
    ).toBe(false);
  });
});

describe("describing a draft and resolving it again", () => {
  test("DS-06: every drafted case comes back unchanged", async () => {
    const cases = await Effect.runPromise(triggerDescribeCases);
    const drafted = cases.flatMap((testCase) =>
      Option.toArray(expectedFields(testCase))
    );
    expect(drafted.length).toBeGreaterThan(30);
    const again = drafted.map(({ draft }) =>
      Either.map(
        resolveDescribed(describeCurrent(draft, EVAL_DIRECTORY), {
          text: draft.prompt,
          refs: draft.refs ?? [],
          scope: draft.scope,
          current: Option.some(draft),
          directory: EVAL_DIRECTORY,
        }),
        (resolved) => resolved.draft
      )
    );
    expect(again).toEqual(drafted.map(({ draft }) => Either.right(draft)));
  });
});

describe("a person reference to yourself", () => {
  const text =
    "whenever something comes into #shipped can u update me in @Charlie Lamb dm";
  const refs = [
    {
      kind: "channel" as const,
      id: "chcv_shipped",
      label: "shipped",
      start: text.indexOf("#shipped"),
      end: text.indexOf("#shipped") + "#shipped".length,
    },
    {
      kind: "person" as const,
      id: "member:UCHARLIE",
      label: "Charlie Lamb",
      start: text.indexOf("@Charlie"),
      end: text.indexOf(" dm"),
    },
  ];
  const resolveWith = (routes: Described["routes"], from?: string[]) =>
    resolveDescribed(
      {
        when: {
          kind: "message",
          where: ["shipped"],
          every: true,
          ...(from === undefined ? {} : { from }),
        },
        routes,
      },
      {
        text,
        refs,
        scope: "personal",
        current: Option.none(),
        directory: EVAL_DIRECTORY,
      }
    );
  const inShipped: MessageWhen = {
    _tag: "Message",
    events: ANY,
    conditions: [
      { fieldId: "where", op: { _tag: "Is", values: ["chcv_shipped"] } },
    ],
  };
  const everythingInShipped = whenOf(inShipped);

  test.each([
    ["no route", []],
    ["the Me route", [{ _tag: "Me" }]],
    [
      "a channel named after you",
      [{ _tag: "Channel", channel: "Charlie Lamb", mode: "draft" }],
    ],
    ["your DMs", [{ _tag: "Channel", channel: "dm", mode: "draft" }]],
  ] as const)("with %s it messages you and watches every sender", (_, routes) => {
    const { draft } = Either.getOrThrow(resolveWith(routes));
    expect(draft.routes).toEqual([{ _tag: "Me" }]);
    expect(draft.when).toEqual(everythingInShipped);
  });

  test("naming yourself as the sender keeps you as the sender", () => {
    const { draft } = Either.getOrThrow(
      resolveWith([{ _tag: "Me" }], ["Charlie Lamb"])
    );
    expect(draft.when).toEqual(
      whenOf({
        ...inShipped,
        conditions: [
          ...inShipped.conditions,
          { fieldId: "from", op: { _tag: "Is", values: ["member:UCHARLIE"] } },
        ],
      })
    );
  });
});
