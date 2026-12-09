import { describe, expect, test } from "bun:test";
import { Effect, Either } from "effect";
import { clopperPearsonLower } from "../../src/links/model/bound";
import {
  CurrentLinkModel,
  LinkModelLive,
  loadLinkModel,
} from "../../src/links/model/link-model-live";
import { populationHash } from "../../src/links/model/population";
import { canonical } from "../../src/links/model/relations";
import { seed } from "../../src/links/model/seed";
import {
  envelopeLinkOf,
  relationClass,
  seedModel,
} from "../../src/links/model/seed-model";
import { trusted } from "../../src/links/model/trust";

const ruleOf = (method: string) => {
  const rule = seedModel.rules.find((row) => row.method === method);
  if (rule === undefined) {
    throw new Error(`missing rule ${method}`);
  }
  return rule;
};

const load = (input: unknown, log: unknown = []) =>
  Effect.runSync(Effect.either(loadLinkModel(input, log)));

const receipt = (hash: string, correct = 200, n = 200) => ({
  rule: "score-discusses",
  populationHash: hash,
  modelVersion: "0.9.0",
  producer: "platt-v1",
  split: "random-real",
  sample: "random-real",
  n,
  correct,
  lower: clopperPearsonLower(correct, n),
  bar: 0.97,
  run: "run-1",
  resultHash: "abc",
  at: "2026-12-01T00:00:00Z",
});

const withReceipt = (receipts: unknown[], fit = "fit") => ({
  ...seed,
  rules: seed.rules.map((rule) =>
    rule.method === "score-discusses"
      ? {
          ...rule,
          calibration: {
            method: "platt",
            a: 1,
            b: 0,
            producer: "platt-v1",
            split: fit,
            n: 400,
          },
          receipts,
        }
      : rule
  ),
});

describe("link model", () => {
  test("the seed loads with the approved rows", () => {
    expect(Either.isRight(load(seed))).toBe(true);
    expect(seedModel.relations).toHaveLength(10);
    expect(seedModel.roles).toHaveLength(7);
    expect(seedModel.producers).toHaveLength(4);
    expect(seedModel.keys).toHaveLength(6);
    expect(seedModel.cues).toHaveLength(4);
    expect(seedModel.patterns).toHaveLength(6);
    expect(seedModel.signals).toHaveLength(7);
    expect(seedModel.nouls).toHaveLength(7);
    expect(seedModel.rules).toHaveLength(27);
  });

  test("the live layer serves the seed with its population hash", () => {
    const loaded = Effect.runSync(
      Effect.provide(CurrentLinkModel, LinkModelLive)
    );
    expect(loaded.model.version).toBe(seed.version);
    expect(loaded.populationHash).toBe(populationHash(seedModel));
  });

  test("relation behaviour and direction come from the model", () => {
    expect(relationClass("fixes")).toBe("cluster");
    expect(relationClass("reverts")).toBe("shared");
    expect(relationClass("reply_to")).toBe("context");
    expect(relationClass("blocks")).toBe("context");
    const link = { from: "a", to: "b", rel: "implemented_by" };
    expect(canonical(seedModel, link)).toEqual({
      from: "b",
      to: "a",
      rel: "implements",
    });
  });

  test("trust is computed: unique owner-set keys, never the branch key or an unreceipted scored rule", () => {
    expect(trusted(seedModel, ruleOf("merged-as"))).toBe(true);
    expect(trusted(seedModel, ruleOf("ships"))).toBe(true);
    expect(trusted(seedModel, ruleOf("thread"))).toBe(true);
    expect(trusted(seedModel, ruleOf("branch"))).toBe(false);
    expect(
      seedModel.rules
        .filter(
          (rule) => rule.kind === "similarity" || rule.kind === "judgement"
        )
        .some((rule) => trusted(seedModel, rule, "implements"))
    ).toBe(false);
  });

  test("a multi-work spread never matches a clustering relation", () => {
    const bad = {
      ...seed,
      rules: seed.rules.map((rule) =>
        rule.method === "score-discusses" ? { ...rule, spread: ["many"] } : rule
      ),
    };
    expect(Either.isLeft(load(bad))).toBe(true);
  });

  test("a rule naming a missing row is rejected", () => {
    const bad = {
      ...seed,
      rules: [
        ...seed.rules,
        { method: "ghost", kind: "structure", key: ["nope"] },
      ],
    };
    expect(Either.isLeft(load(bad))).toBe(true);
    const afterOf = (after: string) => ({
      ...seed,
      keys: seed.keys.map((key) =>
        key.name === "resumed" ? { ...key, after } : key
      ),
    });
    expect(Either.isLeft(load(afterOf("nope")))).toBe(true);
    expect(Either.isLeft(load(afterOf("resumed")))).toBe(true);
  });

  test("rows that would make a text cue trusted, an empty join or a silent rule are rejected", () => {
    const keyed = (change: object) => ({
      ...seed,
      keys: seed.keys.map((key) =>
        key.name === "thread" ? { ...key, ...change } : key
      ),
    });
    const ruled = (method: string, change: object) => ({
      ...seed,
      rules: seed.rules.map((rule) =>
        rule.method === method ? { ...rule, ...change } : rule
      ),
    });
    const { status: _, ...silent } = ruleOf("branch");
    expect(
      [
        ruled("reference", { rel: "implements" }),
        keyed({ claim: [], match: [] }),
        keyed({ claim: ["data.ts"], match: ["data.threadTs", "data.ts"] }),
        {
          ...seed,
          rules: seed.rules.map((rule) =>
            rule.method === "branch" ? silent : rule
          ),
        },
        {
          ...seed,
          relations: seed.relations.map((relation) =>
            relation.name === "mentions"
              ? { ...relation, inverseAliases: [] }
              : relation
          ),
        },
      ].map((input) => Either.isLeft(load(input)))
    ).toEqual([true, true, true, true, true]);
  });

  test("receipts are checked against the population, the invocation log and their counts", () => {
    const calibrated = load(withReceipt([]));
    const hash = Either.isRight(calibrated)
      ? calibrated.right.populationHash
      : "";
    expect(hash).not.toBe(populationHash(seedModel));
    const logged = [{ run: "run-1", resultHash: "abc" }];
    const good = load(withReceipt([receipt(hash)]), logged);
    expect(Either.isRight(good)).toBe(true);
    if (Either.isRight(good)) {
      const rule = good.right.model.rules.find(
        (row) => row.method === "score-discusses"
      );
      expect(rule && trusted(good.right.model, rule)).toBe(true);
    }
    expect(Either.isLeft(load(withReceipt([receipt(hash)]), []))).toBe(true);
    expect(
      Either.isLeft(load(withReceipt([receipt(hash)], "random-real"), logged))
    ).toBe(true);
    expect(
      Either.isLeft(load(withReceipt([receipt("0".repeat(64))]), logged))
    ).toBe(true);
    expect(Either.isLeft(load(withReceipt([receipt(hash, 190)]), logged))).toBe(
      true
    );
    expect(
      Either.isLeft(
        load(withReceipt([{ ...receipt(hash), lower: 0.999 }]), logged)
      )
    ).toBe(true);
  });

  test("the population hash ignores version and receipts but not rules", () => {
    const hash = populationHash(seedModel);
    const loaded = load({ ...seed, version: "2.0.0" });
    expect(Either.isRight(loaded) && loaded.right.populationHash).toBe(hash);
    const changed = load({
      ...seed,
      cues: seed.cues.map((cue) =>
        cue.name === "closing"
          ? { ...cue, words: [...cue.words, "ships"] }
          : cue
      ),
    });
    expect(Either.isRight(changed) && changed.right.populationHash).not.toBe(
      hash
    );
  });
});

describe("envelope refs", () => {
  const pull = { id: "evt_pull", subject: "github:acme/app/pull/7" };
  const commit = "github:acme/app/commit/abc123";

  test("a PR naming its head commit makes the commit a child of the PR, not of its event", () => {
    for (const rel of ["parent_of", "merged_as"]) {
      expect(envelopeLinkOf(pull, commit, rel)).toEqual({
        from: commit,
        to: pull.subject,
        rel: "child_of",
      });
    }
  });

  test("a forward ref still starts at the event", () => {
    expect(envelopeLinkOf(pull, "linear:ENG-1", "implements")).toEqual({
      from: pull.id,
      to: "linear:ENG-1",
      rel: "implements",
    });
  });
});
