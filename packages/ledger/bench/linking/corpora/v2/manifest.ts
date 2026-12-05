import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { v2Corpus } from "./corpus";
import type { Label } from "./label";
import { automated, releaseLabels, ruleOf } from "./release";
import { STRATA, type V2Split } from "./spec";

const RAW = new URL("raw/", import.meta.url);
const sha256 = (value: string) =>
  createHash("sha256").update(value).digest("hex");

const labelDigest = (labels: readonly Label[]) =>
  sha256(
    JSON.stringify(
      labels
        .map(({ focal, verdict, links }) => ({ focal, verdict, links }))
        .toSorted((a, b) => a.focal.localeCompare(b.focal))
    )
  );

export const rawInputs = () =>
  Object.fromEntries(
    readdirSync(RAW)
      .toSorted()
      .map((file) => [file, sha256(readFileSync(new URL(file, RAW), "utf8"))])
  );

export const splitManifest = (split: Exclude<V2Split, "confirm">) => {
  const { corpus, labels } = v2Corpus(split);
  const actorOf = new Map(
    corpus.events.map(({ input }) => [input.idempotencyKey, input.actor])
  );
  const rule = ruleOf(split);
  const released = releaseLabels(
    labels,
    (focal) => actorOf.get(focal),
    "gold",
    rule
  );
  return {
    rule: {
      clusterCap: rule.clusterCap,
      perStratum: Number.isFinite(rule.perStratum) ? rule.perStratum : null,
    },
    events: corpus.events.length,
    inputs: sha256(JSON.stringify(corpus.events.map(({ input }) => input))),
    strata: Object.fromEntries(
      STRATA.map((stratum) => {
        const own = labels.filter((label) => label.stratum === stratum);
        const gold = own.filter(({ status }) => status === "gold");
        const shown = released.filter((label) => label.stratum === stratum);
        return [
          stratum,
          {
            focals: own.length,
            gold: gold.length,
            disputed: own.filter(({ status }) => status === "disputed").length,
            trails: new Set(own.map(({ cluster }) => cluster)).size,
            goldTrails: new Set(gold.map(({ cluster }) => cluster)).size,
            humanGoldTrails: new Set(
              gold
                .filter(({ focal }) => !automated(actorOf.get(focal)))
                .map(({ cluster }) => cluster)
            ).size,
            released: shown.length,
            releasedGold: labelDigest(shown),
          },
        ];
      })
    ),
  };
};

export const manifest = () => ({
  raw: rawInputs(),
  dev: splitManifest("dev"),
  test: splitManifest("test"),
  confirm: { sealed: true },
});

export const MANIFEST = new URL("manifest.json", import.meta.url);

if (import.meta.main) {
  writeFileSync(MANIFEST, `${JSON.stringify(manifest(), null, 1)}\n`);
}
