import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { v2Corpus } from "./corpus";
import {
  HELD_REBUILD_OPT_IN,
  type HeldInputs,
  heldDir,
  heldRebuildOptedIn,
  MANIFEST,
  sha256,
  verifyHeld,
} from "./held";
import type { Label } from "./label";
import { automated, releaseLabels, ruleOf } from "./release";
import { STRATA, type V2Split } from "./spec";

const RAW = new URL("raw/", import.meta.url);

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

const GUIDES = ["BLIND.md", "BLIND-v2.md"] as const;

const guideDigests = () =>
  Object.fromEntries(
    GUIDES.map((file) => [
      file,
      sha256(readFileSync(new URL(file, import.meta.url), "utf8")),
    ])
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

export const committedManifest = () => ({
  raw: rawInputs(),
  guides: guideDigests(),
  dev: splitManifest("dev"),
});

export const HELD_FLAG = "--held-test";

export const heldManifest = <Section = ReturnType<typeof splitManifest>>(
  declared: HeldInputs,
  {
    dir = heldDir("test"),
    optedIn = heldRebuildOptedIn(),
    rebuild = () => splitManifest("test") as Section,
  }: {
    readonly dir?: URL;
    readonly optedIn?: boolean;
    readonly rebuild?: () => Section;
  } = {}
) => {
  if (!optedIn) {
    throw new Error(
      `rebuilding the v2 test section reads the held test inputs: the holder sets ${HELD_REBUILD_OPT_IN}=1 and passes ${HELD_FLAG}`
    );
  }
  verifyHeld("test", dir, declared);
  return { held: { test: declared }, test: rebuild() };
};

export const nextManifest = (
  current: { readonly held: { readonly test: HeldInputs } },
  args: readonly string[],
  dir = heldDir("test")
) => {
  const held = args.includes(HELD_FLAG)
    ? heldManifest(current.held.test, { dir })
    : {};
  return { ...current, ...committedManifest(), ...held };
};

if (import.meta.main) {
  writeFileSync(
    MANIFEST,
    `${JSON.stringify(nextManifest(JSON.parse(readFileSync(MANIFEST, "utf8")), Bun.argv), null, 2)}\n`
  );
}
