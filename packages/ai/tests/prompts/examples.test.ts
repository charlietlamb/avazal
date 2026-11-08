import { describe, expect, test } from "bun:test";
import {
  type ExampleCandidate,
  pickExamples,
} from "../../src/domain/prompts/examples";

const SENDER = "maya@fund.example";

const reply = (
  threadId: string,
  to: string,
  text: string,
  day: number
): ExampleCandidate => ({
  threadId,
  to,
  text,
  at: new Date(Date.UTC(2026, 9, day)),
});

describe("pickExamples", () => {
  test("takes up to four replies to the sender, then fills to five from anyone, one per thread, newest first", () => {
    const candidates = [
      reply("t1", "Maya <maya@fund.example>", "Maya one", 10),
      reply("t1", "maya@fund.example", "Maya one older", 9),
      reply("t2", "maya@fund.example", "Maya two", 8),
      reply("t3", "maya@fund.example", "Maya three", 7),
      reply("t4", "maya@fund.example", "Maya four", 6),
      reply("t5", "maya@fund.example", "Maya five", 5),
      reply("t6", "sam@acme.test", "Sam six", 11),
      reply("t7", "lin@acme.test", "Lin seven", 4),
    ];
    expect(pickExamples(candidates, SENDER, null)).toEqual([
      { text: "Maya one", toSender: true },
      { text: "Maya two", toSender: true },
      { text: "Maya three", toSender: true },
      { text: "Maya four", toSender: true },
      { text: "Sam six", toSender: false },
    ]);
  });

  test("strips quoted text, the signature delimiter and the Gmail signature, and drops empty replies", () => {
    const candidates = [
      reply(
        "t1",
        SENDER,
        "Works for me.\n\nOlive Owner\nFounder, Acme\n\nOn Mon, Maya wrote:\n> can we meet?",
        3
      ),
      reply("t2", SENDER, "Thanks!\n-- \nsent from the road", 2),
      reply("t3", SENDER, "> only a quote", 1),
    ];
    expect(
      pickExamples(candidates, SENDER, "Olive Owner\nFounder, Acme")
    ).toEqual([
      { text: "Works for me.", toSender: true },
      { text: "Thanks!", toSender: true },
    ]);
  });

  test("cuts each example to about 600 characters on a word boundary", () => {
    const long = `${"word ".repeat(200)}end`;
    const [example] = pickExamples(
      [reply("t1", SENDER, long, 1)],
      SENDER,
      null
    );
    expect(example?.text.length).toBe(600);
    expect(example?.text.endsWith("word…")).toBe(true);
  });
});
