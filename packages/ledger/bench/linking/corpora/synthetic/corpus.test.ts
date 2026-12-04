import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { EventInput } from "../../../../src/event";
import type { CorpusSplit } from "../../corpus";
import { syntheticCorpus } from "./corpus";
import { shingles } from "./shingles";
import { SPLITS, type SyntheticSplit } from "./splits";

const started = performance.now();
const corpus = syntheticCorpus();
const elapsedMs = performance.now() - started;

const splits: SyntheticSplit[] = ["dev", "test"];
const byKey = new Map(
  corpus.events.map((event) => [event.input.idempotencyKey, event])
);
const subjectOrg = new Map(
  corpus.events.map((event) => [event.input.subject, event.orgId])
);
const itemOf = new Map(corpus.workItems.map((item) => [item.id, item]));
const IDENTIFIER = /[A-Z]{2,5}-\d+|#\d+|\bPR \d+|\bpr ?\d+|https?:/;
const PARAPHRASE = new Set(["paraphrase", "paraphrase-people"]);

const inSplit = (split: CorpusSplit) =>
  corpus.links.filter(({ workItem }) => itemOf.get(workItem)?.split === split);
const typeOf = (key: string) => byKey.get(key)?.input.type ?? "";
const threadLinks = (split: CorpusSplit) =>
  inSplit(split).filter(
    ({ from, rel }) =>
      typeOf(from) === "slack.message.posted" && rel === "discusses"
  );
const prLinks = (split: CorpusSplit) =>
  inSplit(split).filter(
    ({ from, to }) =>
      typeOf(from) === "github.pull_request.opened" && to.startsWith("linear:")
  );
const counts = (links: { evidence: string }[]) =>
  links.filter(({ evidence }) => PARAPHRASE.has(evidence)).length;

describe("synthetic corpus", () => {
  test("generates quickly", () => {
    expect(elapsedMs).toBeLessThan(5000);
  });

  test("every event decodes against EventInput with no refs", () => {
    const decode = Schema.decodeUnknownSync(EventInput);
    for (const { input } of corpus.events) {
      expect(() => decode(input)).not.toThrow();
      expect(input.refs).toEqual([]);
    }
  });

  test("events are unique and sorted by time then key", () => {
    expect(byKey.size).toBe(corpus.events.length);
    const order = corpus.events.map(
      ({ input }) => `${input.occurredAt}|${input.idempotencyKey}`
    );
    expect(order).toEqual([...order].sort());
  });

  test("every link resolves, stays inside its org and its item split", () => {
    for (const link of corpus.links) {
      const event = byKey.get(link.from);
      expect(event).toBeDefined();
      expect(subjectOrg.get(link.to)).toBe(event?.orgId);
      expect(itemOf.has(link.workItem)).toBe(true);
    }
  });

  test("items never mix splits or orgs, and own every event once", () => {
    const owner = new Map<string, string>();
    for (const item of corpus.workItems) {
      expect(splits as string[]).toContain(item.split);
      for (const key of item.events) {
        expect(owner.has(key)).toBe(false);
        owner.set(key, item.id);
        expect(byKey.get(key)?.orgId).toBe(item.orgId);
      }
    }
    const orgSplits = new Map<string, string>();
    for (const { orgId, split } of corpus.workItems) {
      expect(orgSplits.get(orgId) ?? split).toBe(split);
      orgSplits.set(orgId, split);
    }
  });

  test("dev and test share no domains and no five-word template shingle", () => {
    const names = (split: SyntheticSplit) =>
      SPLITS[split].domains.map(({ name }) => name);
    expect(names("dev").filter((name) => names("test").includes(name))).toEqual(
      []
    );
    const dev = shingles("dev");
    expect([...shingles("test")].filter((shingle) => dev.has(shingle))).toEqual(
      []
    );
  });

  test("test split meets the size and difficulty floors", () => {
    const items = corpus.workItems.filter(({ split }) => split === "test");
    const threads = threadLinks("test");
    const prs = prLinks("test");
    expect(items.length).toBeGreaterThanOrEqual(1800);
    expect(threads.length).toBeGreaterThanOrEqual(1500);
    expect(counts(threads)).toBeGreaterThanOrEqual(600);
    expect(counts(threads) / threads.length).toBeGreaterThanOrEqual(0.35);
    expect(prs.length).toBeGreaterThanOrEqual(700);
    expect(counts(prs)).toBeGreaterThanOrEqual(300);
    const dev = corpus.workItems.filter(({ split }) => split === "dev");
    expect(dev.length / items.length).toBeGreaterThan(0.4);
    expect(dev.length / items.length).toBeLessThan(0.6);
    expect(
      counts(threadLinks("dev")) / threadLinks("dev").length
    ).toBeGreaterThanOrEqual(0.35);
  });

  test("identifier-free evidence carries no identifiers", () => {
    const skip = new Set(["hedged-mention", "two-tickets", "cross-org-twin"]);
    for (const link of threadLinks("test")) {
      const item = itemOf.get(link.workItem);
      if (
        !item ||
        skip.has(item.category) ||
        link.evidence === "caption-number"
      ) {
        continue;
      }
      if (PARAPHRASE.has(link.evidence) || link.evidence === "none") {
        const root = byKey.get(link.from)?.input.data?.ts;
        for (const key of item.events) {
          const { data, text } = byKey.get(key)?.input ?? {};
          if (data?.ts === root || data?.threadTs === root) {
            expect(IDENTIFIER.test(text ?? "")).toBe(false);
          }
        }
      }
    }
    for (const link of prLinks("test").filter(({ evidence }) =>
      PARAPHRASE.has(evidence)
    )) {
      const { input } = byKey.get(link.from) ?? {};
      const ticket = link.to.slice("linear:".length).toLowerCase();
      const haystack =
        `${input?.title} ${input?.text} ${input?.data?.headRef}`.toLowerCase();
      expect(haystack.includes(ticket)).toBe(false);
    }
  });

  test("is deterministic and scales down", () => {
    const small = syntheticCorpus({ scale: 0.02 });
    const again = syntheticCorpus({ scale: 0.02 });
    expect(small.events.map(({ input }) => input.idempotencyKey)).toEqual(
      again.events.map(({ input }) => input.idempotencyKey)
    );
    expect(small.events.length).toBeLessThan(corpus.events.length / 10);
  });
});
