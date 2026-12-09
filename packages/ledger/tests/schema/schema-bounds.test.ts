import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { relationClass } from "../../src/links/model/seed-model";
import { EventInput } from "../../src/schema/envelope";
import { SearchQuery } from "../../src/schema/events-search";
import { TailQuery } from "../../src/schema/events-tail";
import { EventsWriteRequest } from "../../src/schema/events-write";
import { IdentityAssertion } from "../../src/schema/identity";
import { LinkAssertion, LinkEvidence } from "../../src/schema/link";
import { WorkListQuery, WorkSummary } from "../../src/schema/work-list";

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

const EVENT = `evt_${"a".repeat(26)}`;
const QUOTE = { start: 0, end: 200 };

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

  test("accepts only absolute web URLs", () => {
    for (const url of [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "/relative",
      "file:///etc/passwd",
    ]) {
      expect([url, event({ ...envelope, url })]).toEqual([url, false]);
    }
    expect(
      event({ ...envelope, url: "https://github.com/acme/api/pull/7" })
    ).toBe(true);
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

describe("work list bounds", () => {
  const query = decodes(WorkListQuery);
  const summary = decodes(WorkSummary);
  const item = {
    id: `wrk_${"a".repeat(26)}`,
    state: "open",
    openedAt: "2026-12-01T00:00:00Z",
    lastAt: "2026-12-02T00:00:00Z",
  };
  const row = { item, key: "ENG-1", title: "Fix it", board: "todo" };

  test("defaults the limit and accepts each filter", () => {
    expect(Schema.decodeUnknownSync(WorkListQuery)({}).limit).toBe(25);
    expect(
      query({
        board: "deploy_failed",
        person: "per_alex",
        from: "2026-12-01T00:00:00Z",
        to: "2026-12-02T00:00:00Z",
        limit: 100,
      })
    ).toBe(true);
  });

  test("rejects an unknown board state and an out-of-range limit", () => {
    expect(query({ board: "blocked" })).toBe(false);
    expect(query({ limit: 0 })).toBe(false);
    expect(query({ limit: 101 })).toBe(false);
  });

  test("bounds the headline, kinds and people of a summary", () => {
    expect(summary({ ...row, kinds: [], people: [] })).toBe(true);
    expect(
      summary({ ...row, key: "k".repeat(301), kinds: [], people: [] })
    ).toBe(false);
    expect(summary({ ...row, title: "", kinds: [], people: [] })).toBe(false);
    expect(
      summary({
        ...row,
        kinds: Array.from({ length: 9 }, (_, n) => `kind${n}`),
        people: [],
      })
    ).toBe(false);
    expect(
      summary({
        ...row,
        kinds: [],
        people: Array.from({ length: 9 }, (_, n) => ({
          actor: `slack:user:U${n}`,
        })),
      })
    ).toBe(false);
    expect(
      summary({
        ...row,
        kinds: [],
        people: Array.from({ length: 8 }, (_, n) => ({
          actor: `slack:user:U${n}`,
          ...(n % 2 === 0 ? { person: `per_${n}` } : {}),
        })),
      })
    ).toBe(true);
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
        evidence: Array.from({ length: 21 }, () => ({ eventId: EVENT })),
      })
    ).toBe(false);
  });

  test("keeps evidence as references to a sealed event, never quote text", () => {
    const evidence = (item: Record<string, unknown>) =>
      link({ ...assertion, evidence: [item] });
    expect(evidence({ eventId: EVENT, field: "text", span: QUOTE })).toBe(true);
    expect(evidence({ field: "text", span: QUOTE })).toBe(false);
    expect(evidence({ eventId: EVENT, field: "secret plaintext" })).toBe(false);
    expect(evidence({ eventId: EVENT, span: { start: 0, end: 201 } })).toBe(
      false
    );
    expect(evidence({ eventId: EVENT, span: { start: 5, end: 5 } })).toBe(
      false
    );
    const [stored] = Schema.decodeUnknownSync(LinkAssertion)({
      ...assertion,
      evidence: [{ eventId: EVENT, quote: "ship it" }],
    }).evidence;
    expect(stored).toEqual(
      Schema.decodeUnknownSync(LinkEvidence)({ eventId: EVENT })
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

describe("log read bounds", () => {
  const search = decodes(SearchQuery);
  const tail = decodes(TailQuery);
  const PEOPLE = Array.from({ length: 20 }, (_, n) => `per_${n}`);

  test("search needs no query and takes a time range", () => {
    expect(search({})).toBe(true);
    expect(search({ query: "" })).toBe(false);
    expect(
      search({ from: "2026-01-01T00:00:00Z", to: "2026-02-01T00:00:00Z" })
    ).toBe(true);
    expect(search({ from: "yesterday" })).toBe(false);
  });

  test("person is capped at 20 people and sourceKind to wire kinds", () => {
    expect(search({ person: PEOPLE })).toBe(true);
    expect(search({ person: [...PEOPLE, "per_20"] })).toBe(false);
    expect(search({ person: ["charlie"] })).toBe(false);
    expect(search({ sourceKind: ["webhook", "github", "slack"] })).toBe(true);
    expect(search({ sourceKind: ["generic"] })).toBe(false);
  });

  test("tail needs afterSeq and shares the filters and page limit", () => {
    expect(tail({})).toBe(false);
    expect(tail({ afterSeq: 0 })).toBe(true);
    expect(tail({ afterSeq: -1 })).toBe(false);
    expect(tail({ afterSeq: 0, limit: 100 })).toBe(true);
    expect(tail({ afterSeq: 0, limit: 101 })).toBe(false);
    expect(tail({ afterSeq: 0, person: PEOPLE, sourceKind: ["slack"] })).toBe(
      true
    );
    expect(tail({ afterSeq: 0, person: [...PEOPLE, "per_20"] })).toBe(false);
  });

  test("tail defaults to the concise format", () => {
    expect(Schema.decodeUnknownSync(TailQuery)({ afterSeq: 3 })).toEqual({
      afterSeq: 3,
      limit: 25,
      format: "concise",
    });
  });
});
