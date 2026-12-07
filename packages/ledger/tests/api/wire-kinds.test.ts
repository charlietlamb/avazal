import { expect, test } from "bun:test";
import { Schema } from "effect";
import {
  CreatableKind,
  publicKind,
  storedKinds,
} from "../../src/api/sources/wire-kinds";

test("stored kinds map onto one public kind per provider", () => {
  expect(publicKind("generic")).toBe("webhook");
  expect(publicKind("github")).toBe("github");
  expect(publicKind("github_app")).toBe("github");
  expect(publicKind("linear_app")).toBe("linear");
  expect(publicKind("slack")).toBe("slack");
});

test("a public kind filter covers every stored kind behind it", () => {
  expect(storedKinds(["github"])).toEqual(["github", "github_app"]);
  expect(storedKinds(["webhook", "linear"])).toEqual(["generic", "linear_app"]);
});

test("only webhook and github sources can be created, and webhook round-trips", () => {
  expect(Schema.decodeUnknownSync(CreatableKind)("webhook")).toBe("generic");
  expect(Schema.encodeSync(CreatableKind)("generic")).toBe("webhook");
  expect(() => Schema.decodeUnknownSync(CreatableKind)("slack")).toThrow();
});
