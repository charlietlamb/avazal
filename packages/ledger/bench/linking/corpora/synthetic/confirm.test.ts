import { describe, expect, test } from "bun:test";
import { confirmOptedIn } from "../../confirm/opt-in";
import type { CorpusSplit } from "../../corpus";
import { syntheticCorpus } from "./corpus";
import { makeOrg } from "./orgs";
import { shingles } from "./shingles";
import { SPLITS, type SyntheticSplit } from "./splits";

const build = () => {
  const corpus = syntheticCorpus({
    splits: ["dev", "confirm"],
    name: "confirm",
  });
  return {
    corpus,
    byKey: new Map(
      corpus.events.map((event) => [event.input.idempotencyKey, event])
    ),
    itemOf: new Map(corpus.workItems.map((item) => [item.id, item])),
  };
};
let built: ReturnType<typeof build> | undefined;
const fixture = () => {
  built ??= build();
  return built;
};
const IDENTIFIER = /[A-Z]{2,5}-\d+|#\d+|\bPR \d+|\bpr ?\d+|https?:/;
const PARAPHRASE = new Set(["paraphrase", "paraphrase-people"]);

const opened = test.if(confirmOptedIn());
const inSplit = (split: CorpusSplit) => {
  const { corpus, itemOf } = fixture();
  return corpus.links.filter(
    ({ workItem }) => itemOf.get(workItem)?.split === split
  );
};
const typeOf = (key: string) => fixture().byKey.get(key)?.input.type ?? "";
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
const names = (split: SyntheticSplit) =>
  SPLITS[split].domains.map(({ name }) => name);
const orgIds = (split: SyntheticSplit) =>
  SPLITS[split].names.map((_, index) => makeOrg(split, index).id);
const overlap = (a: Iterable<string>, b: Set<string>) =>
  [...a].filter((value) => b.has(value));

describe("confirm corpus", () => {
  opened("is named confirm and labels confirm items as test", () => {
    const { corpus } = fixture();
    expect(corpus.name).toBe("confirm");
    const labels = new Set(corpus.workItems.map(({ split }) => split));
    expect([...labels].sort()).toEqual(["dev", "test"]);
  });

  test.each([
    "dev",
    "test",
  ] as const)("shares no domain name or five-word shingle with %s", (other) => {
    expect(overlap(names("confirm"), new Set(names(other)))).toEqual([]);
    expect(overlap(shingles("confirm"), shingles(other))).toEqual([]);
  });

  test("org ids are disjoint from dev and test", () => {
    const taken = new Set([...orgIds("dev"), ...orgIds("test")]);
    expect(overlap(orgIds("confirm"), taken)).toEqual([]);
    expect(new Set(orgIds("confirm")).size).toBe(SPLITS.confirm.names.length);
    const slugs = new Set([...SPLITS.dev.names, ...SPLITS.test.names]);
    expect(overlap(SPLITS.confirm.names, slugs)).toEqual([]);
  });

  test("defines every template kind the test split defines", () => {
    expect(Object.keys(SPLITS.confirm.templates).sort()).toEqual(
      Object.keys(SPLITS.test.templates).sort()
    );
  });

  opened(
    "confirm meets the size and difficulty floors of the test split",
    () => {
      const items = fixture().corpus.workItems.filter(
        ({ split }) => split === "test"
      );
      const threads = threadLinks("test");
      const prs = prLinks("test");
      expect(items.length).toBeGreaterThanOrEqual(1800);
      expect(threads.length).toBeGreaterThanOrEqual(1500);
      expect(counts(threads)).toBeGreaterThanOrEqual(600);
      expect(counts(threads) / threads.length).toBeGreaterThanOrEqual(0.35);
      expect(prs.length).toBeGreaterThanOrEqual(700);
      expect(counts(prs)).toBeGreaterThanOrEqual(300);
    }
  );

  opened("identifier-free evidence carries no identifiers", () => {
    const { byKey, itemOf } = fixture();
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
  });

  opened("default corpus is unchanged by the confirm split", () => {
    const base = syntheticCorpus({ scale: 0.05 });
    expect(base.name).toBe("synthetic");
    const keys = new Set(base.events.map(({ input }) => input.idempotencyKey));
    const baseOrgs = new Set(base.events.map(({ orgId }) => orgId));
    expect(overlap(orgIds("confirm"), baseOrgs)).toEqual([]);
    const withConfirm = syntheticCorpus({
      scale: 0.05,
      splits: ["dev", "test", "confirm"],
    });
    const prefix = withConfirm.events.filter(({ orgId }) =>
      baseOrgs.has(orgId)
    );
    expect(prefix.map(({ input }) => input.idempotencyKey)).toEqual(
      base.events.map(({ input }) => input.idempotencyKey)
    );
    expect(keys.size).toBe(base.events.length);
  });
});
