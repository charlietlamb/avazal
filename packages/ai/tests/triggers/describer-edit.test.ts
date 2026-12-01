import { describe, expect, test } from "bun:test";
import { nameFrom } from "@avazal/schema/ambient/triggers/trigger";
import { EVAL_DIRECTORY } from "../../evals/trigger-describe/directory";
import { describeCurrent } from "../../src/domain/triggers/describe-current";
import {
  answer,
  draftOfCase,
  expectedWords,
  makeHarness,
} from "./describer-harness";
import { is, message } from "./tv-rules";

const IDS = /org:|chcv_|acred_|member:/;

describe("TriggerDescriber edits and retries", () => {
  test("DS-06: an edit sends the current structure in words and the new text becomes the prompt", async () => {
    const harness = makeHarness();
    const current = await draftOfCase("tv-3");
    const words = describeCurrent(current, EVAL_DIRECTORY);
    const text = "When anything comes in from Acme, DM me a summary of it";
    harness.scripted.scriptObject(
      answer({ ...words, when: { ...words.when, every: true } })
    );
    const reply = await harness.describe(text, { current });
    expect<unknown>(reply).toEqual({
      _tag: "Drafted",
      notes: [],
      unsupported: [],
      draft: {
        ...current,
        name: nameFrom(text),
        prompt: text,
        when: message(is("from", "org:acme")),
      },
    });
    const [request] = harness.scripted.objectRequests();
    expect(request?.prompt.user).toContain('"Acme"');
    expect(request?.prompt.user).not.toMatch(IDS);
  });

  test("DS-06: an edit keeps a post route the current rule already had", async () => {
    const harness = makeHarness();
    const current = await draftOfCase("tv-7");
    const text = "Fridays at 4, summarise the week's bugs in #triage for #eng";
    harness.scripted.scriptObject(
      answer(describeCurrent(current, EVAL_DIRECTORY))
    );
    expect(await harness.describe(text, { current })).toEqual({
      _tag: "Drafted",
      notes: [],
      unsupported: [],
      draft: { ...current, name: nameFrom(text), prompt: text },
    });
  });

  test("an edit keeps the current scope and rejects a team rule watching DMs", async () => {
    const harness = makeHarness();
    const current = { ...(await draftOfCase("tv-3")), scope: "team" } as const;
    const words = describeCurrent(current, EVAL_DIRECTORY);
    harness.scripted.scriptObject(
      answer({ ...words, when: { ...words.when, where: ["DMs"] } })
    );
    expect(await harness.describe("only DMs", { current })).toMatchObject({
      _tag: "Clarify",
      question: "A team trigger can't watch DMs or email.",
    });
  });

  test("a malformed answer is retried once", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(
      answer(7),
      answer(await expectedWords("tv-3"))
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
