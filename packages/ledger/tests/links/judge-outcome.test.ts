import { describe, expect, test } from "bun:test";
import {
  severalFact,
  shortlistFact,
} from "../../src/links/judge/judge-outcome";
import type { WorkDoc } from "../../src/links/judge/work-doc";

const doc = (subject: string) => ({ subject }) as WorkDoc;

describe("judge outcome facts", () => {
  test("the shortlist names each candidate with its score and answer", () => {
    const issue = doc("linear:AUT-38");
    const pull = doc("github:useautumn/autumn/pull/6852");
    expect(
      JSON.parse(
        shortlistFact(
          [
            { doc: pull, score: 0.032_78, cited: false, sharedPeople: 2 },
            { doc: issue, score: 0.016_39, cited: false, sharedPeople: 2 },
          ],
          new Map([[issue, 0.8749]])
        )
      )
    ).toEqual([
      { subject: pull.subject, score: 0.033, answer: 0 },
      { subject: issue.subject, score: 0.016, answer: 0.875 },
    ]);
  });

  test("Jev's answer on whether the source covers several pieces of work is kept", () => {
    expect(
      severalFact("source_several", { c1: 0.98, source_several: 0.1234 })
    ).toEqual({ several: 0.123 });
  });

  test("a source that was never asked about several pieces of work records nothing", () => {
    expect(severalFact("source_several", { c1: 0.98 })).toEqual({});
    expect(severalFact(undefined, { c1: 0.98 })).toEqual({});
  });
});
