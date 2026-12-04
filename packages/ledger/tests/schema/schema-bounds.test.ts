import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { EventInput } from "../../src/schema/envelope";
import { EventsWriteRequest } from "../../src/schema/events-write";
import { IdentityAssertion } from "../../src/schema/identity";
import { LinkAssertion } from "../../src/schema/link";
import { relationClass } from "../../src/schema/relation";

const decodes =
  <A, I>(schema: Schema.Schema<A, I>) =>
  (input: unknown) =>
    Either.isRight(Schema.decodeUnknownEither(schema)(input));

const event = decodes(EventInput);
const link = decodes(LinkAssertion);
const identity = decodes(IdentityAssertion);

const envelope = {
  type: "github.pull_request.opened",
  subject: "github:acme/api/pull/7",
  title: "Fix the export",
};

const assertion = {
  from: "github:acme/api/pull/7",
  to: "linear:ENG-42",
  rel: "fixes",
  op: "assert",
  tier: "extracted",
  confidence: 0.99,
  method: "closing-word",
  linkerVersion: "linker-2026.12.04",
  evidence: [],
};

const nested = (depth: number): Record<string, unknown> =>
  depth === 0 ? {} : { next: nested(depth - 1) };

describe("envelope bounds", () => {
  test("accepts a minimal envelope and defaults its refs", () => {
    expect(Schema.decodeUnknownSync(EventInput)(envelope).refs).toEqual([]);
  });

  test("rejects an oversized subject", () => {
    expect(event({ ...envelope, subject: `github:${"a".repeat(506)}` })).toBe(
      false
    );
    expect(event({ ...envelope, subject: `github:${"a".repeat(505)}` })).toBe(
      true
    );
  });

  test("rejects a subject under the reserved work namespace", () => {
    expect(event({ ...envelope, subject: "work:wrk_1" })).toBe(false);
  });

  test("rejects malformed types, actors and refs", () => {
    expect(event({ ...envelope, type: "Opened" })).toBe(false);
    expect(event({ ...envelope, actor: "github:octocat" })).toBe(false);
    expect(event({ ...envelope, title: "" })).toBe(false);
    expect(
      event({ ...envelope, refs: [{ to: "linear:ENG-1", rel: "Fixes" }] })
    ).toBe(false);
    expect(
      event({
        ...envelope,
        refs: Array.from({ length: 51 }, () => ({
          to: "linear:ENG-1",
          rel: "fixes",
        })),
      })
    ).toBe(false);
  });

  test("bounds data by depth and size", () => {
    expect(event({ ...envelope, data: nested(31) })).toBe(true);
    expect(event({ ...envelope, data: nested(32) })).toBe(false);
    expect(event({ ...envelope, data: { blob: "x".repeat(65_536) } })).toBe(
      false
    );
  });

  test("bounds a write to 100 events", () => {
    const write = decodes(EventsWriteRequest);
    expect(write({ events: [] })).toBe(false);
    expect(write({ events: Array.from({ length: 100 }, () => envelope) })).toBe(
      true
    );
    expect(write({ events: Array.from({ length: 101 }, () => envelope) })).toBe(
      false
    );
  });
});

describe("link bounds", () => {
  test("accepts a machine assertion", () => {
    expect(link(assertion)).toBe(true);
  });

  test("rejects an oversized linker version label", () => {
    expect(link({ ...assertion, linkerVersion: "v".repeat(40) })).toBe(true);
    expect(link({ ...assertion, linkerVersion: "v".repeat(41) })).toBe(false);
  });

  test("rejects envelope tiers, out-of-range confidence and excess evidence", () => {
    expect(link({ ...assertion, tier: "verified" })).toBe(false);
    expect(link({ ...assertion, confidence: 1.01 })).toBe(false);
    expect(
      link({
        ...assertion,
        evidence: Array.from({ length: 21 }, () => ({ field: "title" })),
      })
    ).toBe(false);
    expect(link({ ...assertion, evidence: [{ quote: "q".repeat(201) }] })).toBe(
      false
    );
  });

  test("ties decidedBy to the human tiers", () => {
    expect(link({ ...assertion, decidedBy: "per_charlie" })).toBe(false);
    expect(link({ ...assertion, tier: "rejected" })).toBe(false);
    expect(
      link({ ...assertion, tier: "rejected", decidedBy: "per_charlie" })
    ).toBe(true);
    expect(
      identity({
        actor: "github:user:octocat",
        personId: "per_charlie",
        op: "assert",
        tier: "confirmed",
        confidence: 1,
        method: "human",
      })
    ).toBe(false);
  });

  test("classifies relations, treating unknown ones as context", () => {
    expect(relationClass("fixes")).toBe("cluster");
    expect(relationClass("ships")).toBe("shared");
    expect(relationClass("mentions")).toBe("context");
    expect(relationClass("blocks")).toBe("context");
  });
});
