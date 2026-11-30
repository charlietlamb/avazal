import { describe, expect, test } from "bun:test";
import { Option } from "effect";
import { EVAL_DIRECTORY } from "../../evals/trigger-describe/directory";
import { describeCurrent } from "../../src/domain/triggers/describe-current";
import {
  answer,
  draftOfCase,
  expectedWords,
  makeHarness,
  rule,
} from "./describer-harness";
import { is, message } from "./tv-rules";

const IDS = /org:|chcv_|acred_|member:/;

describe("TriggerDescriber edits and retries", () => {
  test("DS-06: an edit sends the current rule in words and changes only what was asked", async () => {
    const harness = makeHarness();
    const current = await draftOfCase("tv-3");
    const words = describeCurrent(current, EVAL_DIRECTORY);
    harness.scripted.scriptObject(
      answer({
        ...words,
        when: { ...words.when, priority: ["normal"] },
      })
    );
    const reply = await harness.describe(
      "make it normal priority",
      Option.some(current)
    );
    expect<unknown>(reply).toEqual({
      _tag: "Drafted",
      notes: [],
      draft: {
        ...current,
        when: message(is("priority", "normal"), is("from", "org:acme")),
      },
    });
    const [request] = harness.scripted.objectRequests();
    expect(request?.prompt.user).toContain('"Acme"');
    expect(request?.prompt.user).not.toMatch(IDS);
  });

  test("DS-06: an edit keeps a post route the current rule already had", async () => {
    const harness = makeHarness();
    const current = await draftOfCase("tv-7");
    harness.scripted.scriptObject(
      answer({
        ...describeCurrent(current, EVAL_DIRECTORY),
        name: "Weekly bugs",
      })
    );
    expect(await harness.describe("rename it", Option.some(current))).toEqual({
      _tag: "Drafted",
      notes: [],
      draft: { ...current, name: "Weekly bugs" },
    });
  });

  test("an edit keeps the current scope and rejects a team rule watching DMs", async () => {
    const harness = makeHarness();
    const current = { ...(await draftOfCase("tv-3")), scope: "team" } as const;
    const words = describeCurrent(current, EVAL_DIRECTORY);
    harness.scripted.scriptObject(
      answer({ ...words, when: { ...words.when, where: ["DMs"] } })
    );
    expect(
      await harness.describe("only DMs", Option.some(current))
    ).toMatchObject({
      _tag: "Clarify",
      question: "A team trigger can't watch DMs or email.",
    });
  });

  test("a malformed answer is retried once", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(
      answer(7),
      answer(rule(await expectedWords("tv-3")))
    );
    expect(await harness.describe("urgent from Acme")).toMatchObject({
      _tag: "Drafted",
    });
    expect(harness.scripted.objectRequests()).toHaveLength(2);
  });

  test("two malformed answers return Clarify after exactly two calls", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(answer(7), answer(8));
    expect(await harness.describe("urgent from Acme")).toMatchObject({
      _tag: "Clarify",
    });
    expect(harness.scripted.objectRequests()).toHaveLength(2);
  });

  test("an unavailable model is not retried", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject({ _tag: "Unavailable", reason: "down" });
    expect(await harness.describe("urgent from Acme")).toMatchObject({
      _tag: "Clarify",
    });
    expect(harness.scripted.objectRequests()).toHaveLength(1);
  });
});
