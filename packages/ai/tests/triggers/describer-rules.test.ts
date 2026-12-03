import { describe, expect, test } from "bun:test";
import { TRIGGER_DESCRIBE_SYSTEM } from "../../src/domain/triggers/describe-system";
import {
  answer,
  caseInput,
  expectedWords,
  makeHarness,
} from "./describer-harness";
import { TV_RULES, verbatim } from "./tv-rules";

describe("TriggerDescriber rules", () => {
  test.each(
    TV_RULES
  )("DS-01: %s resolves to exact fields with the words kept verbatim", async (id, want) => {
    const harness = makeHarness();
    harness.scripted.scriptObject(answer(await expectedWords(id)));
    const { text } = await caseInput(id);
    expect<unknown>(await harness.describeCase(id)).toEqual(
      verbatim(text, want)
    );
  });

  test("DS-09: the owner's todo sentence watches the Todos list and updates the matched item", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(answer(await expectedWords("item-01")));
    expect(await harness.describeCase("item-01")).toMatchObject({
      _tag: "Drafted",
      draft: {
        when: {
          sources: [
            {
              conditions: [
                {
                  fieldId: "item",
                  op: { _tag: "Is", values: ["chcv_general/F0TODOS"] },
                },
              ],
            },
          ],
        },
        routes: [
          {
            _tag: "List",
            conversationId: "chcv_general",
            listId: "F0TODOS",
            action: "update",
          },
        ],
      },
    });
  });

  test("DS-09: an update route alone still watches its list", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(
      answer({
        when: { kind: "message", every: true },
        routes: [
          { _tag: "List", list: "Todos", action: "update", comment: true },
        ],
      })
    );
    expect(await harness.describe("keep todos current")).toMatchObject({
      draft: {
        when: {
          sources: [
            {
              conditions: [
                {
                  fieldId: "item",
                  op: { _tag: "Is", values: ["chcv_general/F0TODOS"] },
                },
              ],
            },
          ],
        },
        routes: [{ action: "update", comment: true }],
      },
    });
  });

  test("DS-01: the request goes out as one describe call on the system prompt", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(answer(await expectedWords("tv-3")));
    await harness.describe("urgent from Acme");
    const [request, ...others] = harness.scripted.objectRequests();
    expect(others).toEqual([]);
    expect(request).toMatchObject({
      task: "describe",
      prompt: { system: TRIGGER_DESCRIBE_SYSTEM },
    });
  });

  test("DS-02: 'reply to them' stays a draft even when the model says post", async () => {
    const harness = makeHarness();
    const words = await expectedWords("draft-01");
    harness.scripted.scriptObject(
      answer({ ...words, routes: [{ _tag: "Thread", mode: "post" }] })
    );
    expect(await harness.describeCase("draft-01")).toMatchObject({
      _tag: "Drafted",
      draft: { routes: [{ _tag: "Thread", mode: "draft" }] },
      notes: [expect.stringContaining("draft")],
    });
  });

  test("DS-02: a draft the model gives is kept without a note", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(answer(await expectedWords("draft-01")));
    expect(await harness.describeCase("draft-01")).toMatchObject({
      draft: { routes: [{ _tag: "Thread", mode: "draft" }] },
      notes: [],
    });
  });

  test("the word post keeps a post route", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(answer(await expectedWords("tv-2")));
    expect(await harness.describe("post an acknowledgement")).toMatchObject({
      draft: { routes: [{ _tag: "Thread", mode: "post" }] },
    });
  });

  test("DS-05: a connected agent posting in a shared channel says it will ask first", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(answer(await expectedWords("ask-first-01")));
    expect(await harness.describeCase("ask-first-01")).toMatchObject({
      _tag: "Drafted",
      notes: ["Claude will ask first before it posts in a shared channel."],
    });
  });

  test("DS-05: with no agent named, the first connected key runs it and asks first in a shared channel", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(answer(await expectedWords("tv-2")));
    expect(await harness.describe("post an acknowledgement")).toMatchObject({
      draft: { agent: { _tag: "Connected", connectionId: "acred_capy" } },
      notes: ["Capy will ask first before it posts in a shared channel."],
    });
  });

  test("DS-05: a connected agent posting to an internal channel adds no note", async () => {
    const harness = makeHarness();
    harness.scripted.scriptObject(answer(await expectedWords("case-14")));
    expect(await harness.describe("have Capy post in #eng")).toMatchObject({
      notes: [],
    });
  });
});
