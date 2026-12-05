import { existsSync } from "node:fs";
import { worldOf } from "../../corpus";
import { v2Corpus } from "./corpus";
import { batchesDir } from "./generated";
import { releaseLabels } from "./release";
import type { V2Split } from "./spec";

export const v2Arena = (split: Exclude<V2Split, "confirm">) => {
  if (split !== "dev" && !existsSync(batchesDir(split))) {
    throw new Error(
      `v2 ${split} is held by the benchmark thread; only dev is open`
    );
  }
  const { corpus, labels } = v2Corpus(split);
  const world = worldOf(corpus);
  const subjectOf = new Map(
    corpus.events.map(({ input }) => [input.idempotencyKey, input.subject])
  );
  const stratumOf = new Map(
    releaseLabels(labels).map(({ focal, stratum }) => [
      subjectOf.get(focal),
      stratum,
    ])
  );
  const seen = new Set<string>();
  const focals = world.inputs.filter(({ subject }) => {
    const first = stratumOf.has(subject) && !seen.has(subject);
    seen.add(subject);
    return first;
  });
  return {
    world,
    focals,
    familyOf: ({ subject }: { readonly subject: string }) =>
      stratumOf.get(subject) ?? "context",
  };
};
