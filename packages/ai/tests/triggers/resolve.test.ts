import { describe, expect, test } from "bun:test";
import type { ReportRoute } from "@avazal/schema/ambient/triggers/trigger";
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
  const credential = (
    word: string | undefined,
    among = keys
  ): string | undefined =>
    Either.getOrUndefined(
      Either.map(resolveAgent(word, among), (agent) =>
        agent._tag === "Connected" ? agent.connectionId : agent._tag
      )
    );

  test("Avazal is never offered, so naming it is a Clarify", () => {
    const reply = resolveAgent(" avazal ", keys);
    expect(Either.isLeft(reply)).toBe(true);
    expect(Either.isLeft(reply) && reply.left.choices.join()).not.toContain(
      "Avazal"
    );
  });

  test("no agent named uses the only connected agent", () => {
    expect(credential(undefined, keys.slice(1, 2))).toBe("acred_claude");
  });

  test("no agent named with several connected agents is a Clarify", () => {
    expect(credential(undefined)).toBeUndefined();
  });

  test("no agent named and none connected is a Clarify", () => {
    expect(credential(undefined, [])).toBeUndefined();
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
          text: "post",
          current: Option.some(draft),
          directory: EVAL_DIRECTORY,
        }),
        (resolved) => resolved.draft
      )
    );
    expect(again).toEqual(drafted.map(({ draft }) => Either.right(draft)));
  });
});
