import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { SharedCard } from "./api";

const KEYS = ["kind", "sharerName", "source", "state", "workspaceName"];

const leaky = {
  state: "sign_in",
  workspaceName: "Autumn",
  kind: "list",
  sharerName: "Sam",
  source: { _tag: "Private" },
  title: "Q4 launch",
  items: ["secret"],
} as const;

describe("SharedCard", () => {
  test("encodes only its declared keys, never a title", () => {
    const encoded = Schema.encodeSync(SharedCard)(leaky);
    expect(Object.keys(encoded).sort()).toEqual(KEYS);
  });

  test("declares no title or content field", () => {
    expect(Object.keys(SharedCard.fields).sort()).toEqual(KEYS);
  });
});
