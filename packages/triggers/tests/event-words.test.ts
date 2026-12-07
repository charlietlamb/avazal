import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { githubClause } from "../src/schema/event-words";
import { LedgerGithubWhen } from "../src/schema/github-when";

const sentence = (patch: object) =>
  githubClause(
    Schema.decodeUnknownSync(LedgerGithubWhen)({
      _tag: "Github",
      repositories: { _tag: "Only", values: ["42"] },
      branches: { _tag: "Any" },
      ...patch,
    }),
    () => "acme/app"
  );

describe("githubClause", () => {
  test.each([
    [
      {
        deployments: { _tag: "Only", values: ["production"] },
        chain: { linearLabels: { _tag: "Only", values: ["customer issue"] } },
      },
      "a deploy reaches production in acme/app for a chain with a Linear ticket labeled customer issue",
    ],
    [{ deployments: { _tag: "Any" } }, "there's deploy activity in acme/app"],
    [
      { deployments: { _tag: "Only", values: ["production", "preview"] } },
      "a deploy reaches production or reaches a preview in acme/app",
    ],
    [
      { pullRequests: { _tag: "Only", values: ["merged"] } },
      "a pull request is merged in acme/app",
    ],
  ])("%j reads %p", (patch, expected) => {
    expect(sentence(patch)).toBe(expected);
  });
});
