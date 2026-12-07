import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { ScheduleWhen, TriggerDraft } from "./trigger";

const decode = Schema.decodeUnknownEither(TriggerDraft);

const base = {
  name: "Bugs",
  scope: "personal",
  agent: { _tag: "Connected", connectionId: "acred_a", targetId: null },
  prompt: "Find the cause",
};

const messageWhen = (condition: unknown) => ({
  sources: [{ _tag: "Message", conditions: [condition] }],
});

const channel = (index: number) => `chcv_${index}`;

const rejected = (draft: unknown) => Either.isLeft(decode(draft));

describe("TriggerDraft hostile sizes", () => {
  test("rejects thousands of routes", () => {
    const routes = Array.from({ length: 5000 }, (_, index) => ({
      _tag: "Channel",
      conversationId: channel(index),
    }));
    expect(
      rejected({
        ...base,
        when: messageWhen({
          fieldId: "where",
          op: { _tag: "Is", values: ["C"] },
        }),
        routes,
      })
    ).toBe(true);
  });

  test("rejects thousands of schedule reads", () => {
    const reads = Array.from({ length: 5000 }, (_, index) => channel(index));
    expect(
      rejected({
        ...base,
        when: {
          sources: [{ _tag: "Schedule", days: ["monday"], at: "09:00", reads }],
        },
      })
    ).toBe(true);
  });

  test("rejects thousands of condition values", () => {
    const values = Array.from({ length: 5000 }, (_, index) => `C${index}`);
    expect(
      rejected({
        ...base,
        when: messageWhen({ fieldId: "where", op: { _tag: "Is", values } }),
      })
    ).toBe(true);
  });

  test("rejects a megabyte of search text", () => {
    expect(
      rejected({
        ...base,
        when: messageWhen({
          fieldId: "about",
          op: { _tag: "Contains", text: "x".repeat(1_000_000) },
        }),
      })
    ).toBe(true);
  });

  test("rejects a megabyte reference id", () => {
    expect(
      rejected({
        ...base,
        prompt: "ask @Ann",
        refs: [
          {
            kind: "person",
            id: "u".repeat(1_000_000),
            label: "Ann",
            start: 4,
            end: 8,
          },
        ],
        when: messageWhen({
          fieldId: "where",
          op: { _tag: "Is", values: ["C"] },
        }),
      })
    ).toBe(true);
  });

  test("still accepts an ordinary draft", () => {
    expect(
      Either.isRight(
        decode({
          ...base,
          when: messageWhen({
            fieldId: "about",
            op: { _tag: "Contains", text: "outage" },
          }),
          routes: [{ _tag: "Thread" }, { _tag: "Me" }],
        })
      )
    ).toBe(true);
  });

  test("a stored schedule over the draft limits still reads back", () => {
    const reads = Array.from({ length: 80 }, (_, index) => channel(index));
    const stored = { _tag: "Schedule", days: ["monday"], at: "09:00", reads };
    expect(
      Either.isRight(Schema.decodeUnknownEither(ScheduleWhen)(stored))
    ).toBe(true);
    expect(rejected({ ...base, when: { sources: [stored] } })).toBe(true);
  });
});
