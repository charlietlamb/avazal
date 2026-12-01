import { describe, expect, test } from "bun:test";
import { answer, makeHarness, rule } from "./describer-harness";

describe("TriggerDescriber questions", () => {
  test("DS-03: an ambiguous channel name returns Clarify with its choices", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(
      answer(
        rule({
          when: { kind: "message", type: ["bug"], where: ["billing"] },
          routes: [],
        })
      )
    );
    expect(await harness.describe("bugs in #billing")).toEqual({
      _tag: "Clarify",
      question: 'Which channel did you mean by "billing"?',
      choices: ["#billing-eu", "#billing-us"],
    });
  });

  test("an unknown channel returns Clarify instead of a guess", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(
      answer(
        rule({
          when: { kind: "message", where: ["nonexistent"] },
          routes: [],
        })
      )
    );
    expect(await harness.describe("anything in #nonexistent")).toMatchObject({
      _tag: "Clarify",
      question: 'I couldn\'t find a channel called "nonexistent".',
    });
  });

  test("an ambiguous person returns Clarify with both names", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(
      answer(rule({ when: { kind: "message", from: ["Dana"] }, routes: [] }))
    );
    expect(await harness.describe("from Dana")).toMatchObject({
      _tag: "Clarify",
      choices: ["Dana Reyes", "Dana Whitfield"],
    });
  });

  test("a missing agent returns Clarify listing the usable ones", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(
      answer(
        rule({
          agent: "Devin",
          when: { kind: "message", type: ["bug"] },
          routes: [],
        })
      )
    );
    const reply = await harness.describe("have Devin fix bugs");
    expect(reply).toMatchObject({
      _tag: "Clarify",
      choices: [
        "Capy ••••capy",
        "Claude Code ••••aude",
        "Codex ••••_one",
        "Codex ••••_two",
      ],
    });
  });

  test("two keys for one agent return Clarify", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(
      answer(
        rule({
          agent: "Codex",
          when: { kind: "message", priority: ["urgent"] },
          routes: [],
        })
      )
    );
    expect(await harness.describe("have Codex look")).toMatchObject({
      _tag: "Clarify",
      question: "Which Codex key should run it?",
    });
  });

  test("DS-04: a time with no day returns Clarify", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(
      answer(rule({ when: { kind: "schedule", at: "09:00" }, routes: [] }))
    );
    expect(await harness.describe("at 9, DM me")).toMatchObject({
      _tag: "Clarify",
      question: "Which days should it run?",
    });
  });

  test("a message rule that watches nothing returns Clarify", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(
      answer(rule({ when: { kind: "message" }, routes: [] }))
    );
    expect(await harness.describe("do something")).toMatchObject({
      _tag: "Clarify",
    });
  });

  test("a clarification from the model is passed through", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(
      answer({ _tag: "Clarify", question: "Which days?", choices: ["Mondays"] })
    );
    expect(await harness.describe("at 9")).toEqual({
      _tag: "Clarify",
      question: "Which days?",
      choices: ["Mondays"],
    });
  });

  test("a schedule with a thread route fails the schema and returns its message", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(
      answer(
        rule({
          when: { kind: "schedule", days: ["monday"], at: "09:00" },
          routes: [{ _tag: "Thread", mode: "draft" }],
        })
      )
    );
    expect(await harness.describe("Mondays at 9, reply")).toMatchObject({
      _tag: "Clarify",
      question: "A schedule has no thread to reply in.",
    });
  });
});
