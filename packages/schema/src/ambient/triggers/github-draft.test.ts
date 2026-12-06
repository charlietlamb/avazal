import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { TriggerDraft } from "./trigger";

const github = (patch: object) => ({
  name: "Watch main",
  scope: "personal",
  when: {
    _tag: "Github",
    repositories: { _tag: "Any" },
    branches: { _tag: "Only", values: ["main"] },
    ...patch,
  },
  agent: { _tag: "Connected", connectionId: "acred_a", targetId: null },
  prompt: "Review it",
});

const decode = Schema.decodeUnknownEither(TriggerDraft);

describe("TriggerDraft GitHub branch filters", () => {
  test("pull request events on a branch save", () => {
    const opened = github({
      pullRequests: { _tag: "Only", values: ["opened"] },
    });
    expect(Either.isRight(decode(opened))).toBe(true);
  });

  test.each([
    { pullRequests: { _tag: "Only", values: ["commented"] } },
    { issues: { _tag: "Only", values: ["opened"] } },
  ])("%j on a branch is refused", (patch) => {
    expect(Either.isLeft(decode(github(patch)))).toBe(true);
  });
});
