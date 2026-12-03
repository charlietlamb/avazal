import { describe, expect, test } from "bun:test";
import type { PromptRefTarget } from "@avazal/schema/ambient/triggers/prompt";
import { nameFrom } from "@avazal/schema/ambient/triggers/trigger";
import { promptOf } from "../../evals/trigger-describe/case";
import { answer, makeHarness } from "./describer-harness";
import { is } from "./tv-rules";

const channel = (slug: string, label = slug): PromptRefTarget => ({
  kind: "channel",
  id: `chcv_${slug}`,
  label,
});

const SHIPPED = channel("shipped");
const SUPPORT = channel("support");

const describeWith = async (
  text: string,
  refs: readonly PromptRefTarget[],
  words: object,
  rest: object = {}
) => {
  const harness = makeHarness();
  harness.scripted.scriptObject(answer(words));
  const reply = await harness.describe(text, {
    ...promptOf({ text, refs }),
    ...rest,
  });
  return { reply, harness };
};

const whenOf = (reply: unknown) =>
  (
    reply as {
      draft: {
        when: {
          fitsPrompt: boolean;
          sources: readonly { conditions: unknown }[];
        };
      };
    }
  ).draft.when;

const conditionsOf = (reply: unknown) => whenOf(reply).sources[0]?.conditions;

const fitsPromptOf = (reply: unknown) => whenOf(reply).fitsPrompt;

describe("TriggerDescriber plain prompt and references", () => {
  test("the owner's words are the prompt untouched and the name is cut to 60", async () => {
    const text =
      "  When   a customer in #support reports a bug,\n draft a reply that thanks them and says the team is on it, then follow up tomorrow.";
    const { reply } = await describeWith(text.trim(), [SUPPORT], {
      when: { kind: "message", where: ["support"], every: false },
      routes: [],
    });
    expect(reply).toMatchObject({
      _tag: "Drafted",
      draft: { prompt: text.trim(), name: nameFrom(text), refs: [SUPPORT] },
    });
    expect(
      reply._tag === "Drafted" && reply.draft.name.length
    ).toBeLessThanOrEqual(60);
  });

  test("a prompt with no references stores none", async () => {
    const { reply } = await describeWith("anything new in support", [], {
      when: { kind: "message", where: ["support"], every: true },
      routes: [],
    });
    expect(reply).toMatchObject({ _tag: "Drafted" });
    expect(reply._tag === "Drafted" && "refs" in reply.draft).toBe(false);
  });

  test("a reference wins over a model word that would be ambiguous", async () => {
    const { reply } = await describeWith(
      "Anything in #billing, DM me",
      [channel("billing-eu", "billing")],
      {
        when: { kind: "message", where: ["billing"], every: true },
        routes: [],
      }
    );
    expect(conditionsOf(reply)).toEqual([is("where", "chcv_billing-eu")]);
  });

  test("a channel reference the model did not place is added to where", async () => {
    const { reply } = await describeWith(
      "Tell me about everything new in #shipped",
      [SHIPPED],
      { when: { kind: "message", every: true }, routes: [] }
    );
    expect(conditionsOf(reply)).toEqual([is("where", "chcv_shipped")]);
  });

  test("a place reference is added to where like a channel", async () => {
    const { reply } = await describeWith(
      "Anything urgent in DMs",
      [{ kind: "channel", id: "@dms", label: "DMs" }],
      { when: { kind: "message", every: false }, routes: [] }
    );
    expect(conditionsOf(reply)).toEqual([is("where", "@dms")]);
    expect(fitsPromptOf(reply)).toBe(true);
  });

  test("a channel reference the model placed in a route is not added to where", async () => {
    const { reply } = await describeWith(
      "Anything urgent, send #eng a summary",
      [channel("eng")],
      {
        when: { kind: "message", every: false },
        routes: [{ _tag: "Channel", channel: "eng", mode: "draft" }],
      }
    );
    expect(conditionsOf(reply)).toEqual([]);
    expect(fitsPromptOf(reply)).toBe(true);
  });

  test("a channel reference the model did not place on a schedule is added to reads", async () => {
    const { reply } = await describeWith(
      "Fridays at 4, summarise #triage and DM me",
      [channel("triage")],
      {
        when: { kind: "schedule", days: ["friday"], at: "16:00" },
        routes: [],
      }
    );
    expect(reply).toMatchObject({
      draft: {
        when: { sources: [{ _tag: "Schedule", reads: ["chcv_triage"] }] },
      },
    });
  });

  test("a person reference the model did not place becomes from", async () => {
    const maya: PromptRefTarget = {
      kind: "person",
      id: "member:UMAYA",
      label: "Maya",
    };
    const { reply } = await describeWith(
      "Whenever @Maya asks about billing, DM me",
      [maya],
      { when: { kind: "message", every: false }, routes: [] }
    );
    expect(conditionsOf(reply)).toEqual([is("from", "member:UMAYA")]);
    expect(fitsPromptOf(reply)).toBe(true);
  });

  test("a person reference the model placed under the same word is not added twice", async () => {
    const maya: PromptRefTarget = {
      kind: "person",
      id: "member:UMAYA",
      label: "Maya",
    };
    const { reply } = await describeWith(
      "Whenever @Maya writes, DM me",
      [maya],
      { when: { kind: "message", from: ["maya"], every: true }, routes: [] }
    );
    expect(conditionsOf(reply)).toEqual([is("from", "member:UMAYA")]);
  });

  test("an agent reference picks that exact key even when the word is ambiguous", async () => {
    const { reply } = await describeWith(
      "Have @Codex look at urgent bugs",
      [{ kind: "agent", id: "acred_codex_two", label: "Codex" }],
      { agent: "Codex", when: { kind: "message", every: false }, routes: [] }
    );
    expect(reply).toMatchObject({
      draft: {
        agent: { _tag: "Connected", connectionId: "acred_codex_two" },
      },
    });
  });

  test("a list reference maps the model's list word to that list", async () => {
    const { reply } = await describeWith(
      "Update the Launch checklist when a message is about it",
      [
        {
          kind: "list",
          id: "chcv_general/F0LAUNCH",
          label: "Launch checklist",
        },
      ],
      {
        when: { kind: "message", item: "launch checklist", every: true },
        routes: [{ _tag: "List", list: "Launch checklist", action: "update" }],
      }
    );
    expect(conditionsOf(reply)).toEqual([is("item", "chcv_general/F0LAUNCH")]);
    expect(reply).toMatchObject({
      draft: {
        routes: [
          {
            _tag: "List",
            conversationId: "chcv_general",
            listId: "F0LAUNCH",
            action: "update",
          },
        ],
      },
    });
  });

  test("every=false asks that a message also fit the words", async () => {
    const { reply } = await describeWith(
      "Reply when #support gets a bug",
      [SUPPORT],
      {
        when: { kind: "message", where: ["support"], every: false },
        routes: [],
      }
    );
    expect(conditionsOf(reply)).toEqual([is("where", "chcv_support")]);
    expect(fitsPromptOf(reply)).toBe(true);
  });

  test("a missing every flag is read as only the messages that fit", async () => {
    const { reply } = await describeWith("when a bug comes in", [], {
      when: { kind: "message" },
      routes: [],
    });
    expect(conditionsOf(reply)).toEqual([]);
    expect(fitsPromptOf(reply)).toBe(true);
  });

  test("every=true does not ask that a message fit the words", async () => {
    const { reply } = await describeWith("everything in #support", [SUPPORT], {
      when: { kind: "message", where: ["support"], every: true },
      routes: [],
    });
    expect(conditionsOf(reply)).toEqual([is("where", "chcv_support")]);
    expect(fitsPromptOf(reply)).toBe(false);
  });

  test("every=true naming nothing watches every message it can see", async () => {
    const { reply } = await describeWith("DM me everything", [], {
      when: { kind: "message", every: true },
      routes: [],
    });
    expect(reply).toMatchObject({ _tag: "Drafted" });
    expect(conditionsOf(reply)).toEqual([]);
  });

  test("a plain prompt naming no place is judged by its words, anywhere", async () => {
    const { reply } = await describeWith(
      "DM me a short summary of what shipped",
      [],
      { when: { kind: "message", every: false }, routes: [] }
    );
    expect(conditionsOf(reply)).toEqual([]);
    expect(fitsPromptOf(reply)).toBe(true);
  });

  test("what the words ask for that no route can do comes back as unsupported", async () => {
    const { reply } = await describeWith(
      "When a bug is reported, create a Linear issue and DM me",
      [],
      {
        when: { kind: "message", every: false },
        routes: [],
        unsupported: ["create a Linear issue"],
      }
    );
    expect(reply).toMatchObject({
      _tag: "Drafted",
      unsupported: ["create a Linear issue"],
    });
  });

  test("nothing unsupported comes back as an empty list", async () => {
    const { reply } = await describeWith("anything urgent", [], {
      when: { kind: "message", every: false },
      routes: [],
    });
    expect(reply).toMatchObject({ _tag: "Drafted", unsupported: [] });
  });

  test("a team rule with a DMs reference is a Clarify", async () => {
    const { reply } = await describeWith(
      "Tell me about everything in DMs",
      [{ kind: "channel", id: "@dms", label: "DMs" }],
      { when: { kind: "message", every: true }, routes: [] },
      { scope: "team" }
    );
    expect(reply).toEqual({
      _tag: "Clarify",
      question: "A team trigger can't watch DMs or email.",
      choices: [],
    });
  });

  test("the scope asked for is kept on the draft", async () => {
    const { reply } = await describeWith(
      "Everything in #shipped",
      [SHIPPED],
      { when: { kind: "message", every: true }, routes: [] },
      { scope: "team" }
    );
    expect(reply).toMatchObject({ draft: { scope: "team" } });
  });

  test("a reference to something the member cannot see is a Clarify", async () => {
    const { reply } = await describeWith(
      "Anything new in #secret",
      [channel("secret")],
      { when: { kind: "message", where: ["secret"], every: true }, routes: [] }
    );
    expect(reply).toMatchObject({
      _tag: "Clarify",
      question: expect.stringContaining("#secret"),
    });
  });

  test("a reference to an agent that is not connected is a Clarify", async () => {
    const { reply } = await describeWith(
      "Have @Devin look at bugs",
      [{ kind: "agent", id: "acred_devin", label: "Devin" }],
      { when: { kind: "message", every: false }, routes: [] }
    );
    expect(reply).toMatchObject({ _tag: "Clarify" });
  });

  test("the model sees the reference labels and never an id", async () => {
    const { harness } = await describeWith(
      "Whenever @Maya posts in #shipped, DM me",
      [{ kind: "person", id: "member:UMAYA", label: "Maya" }, SHIPPED],
      { when: { kind: "message", every: true }, routes: [] }
    );
    const [request] = harness.scripted.objectRequests();
    expect(JSON.parse(request?.prompt.user ?? "{}")).toEqual({
      request: "Whenever @Maya posts in #shipped, DM me",
      references: [
        { kind: "person", label: "Maya" },
        { kind: "channel", label: "shipped" },
      ],
    });
  });

  test("mentioning yourself as the destination drafts a rule that messages you", async () => {
    const text =
      "whenever something comes into #shipped can u update me in @Charlie Lamb dm";
    const { reply, harness } = await describeWith(
      text,
      [
        SHIPPED,
        { kind: "person", id: "member:UCHARLIE", label: "Charlie Lamb" },
      ],
      {
        when: { kind: "message", where: ["shipped"], every: true },
        routes: [{ _tag: "Channel", channel: "Charlie Lamb", mode: "draft" }],
      }
    );
    const [request] = harness.scripted.objectRequests();
    expect(JSON.parse(request?.prompt.user ?? "{}").references).toEqual([
      { kind: "channel", label: "shipped" },
      { kind: "person", label: "Charlie Lamb", me: true },
    ]);
    expect(reply).toMatchObject({
      _tag: "Drafted",
      draft: { routes: [{ _tag: "Me" }] },
    });
    expect(conditionsOf(reply)).toEqual([is("where", "chcv_shipped")]);
  });

  test("references that do not point at their own words are refused by the input schema", async () => {
    const { DescribeInput } = await import(
      "@avazal/schema/ambient/triggers/describe"
    );
    const { Schema } = await import("effect");
    const { text, refs } = promptOf({
      text: "Anything in #shipped",
      refs: [SHIPPED],
    });
    expect(
      Schema.is(DescribeInput)({
        text,
        refs: refs.map((ref) => ({ ...ref, start: ref.start + 1 })),
      })
    ).toBe(false);
  });
});
