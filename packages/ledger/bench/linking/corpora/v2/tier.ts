import { worldOf } from "../../corpus";
import { v2Corpus } from "./corpus";
import { releaseLabels } from "./release";
import type { V2Split } from "./spec";

export const DISPUTED = "disputed:";

export const v2Arena = (split: Exclude<V2Split, "confirm">) => {
  const { corpus, labels } = v2Corpus(split);
  const world = worldOf(corpus);
  const byKey = new Map(
    corpus.events.map(({ input }) => [input.idempotencyKey, input])
  );
  const actorOf = (focal: string) => byKey.get(focal)?.actor;
  const stratumOf = new Map([
    ...releaseLabels(labels, actorOf).map(
      ({ focal, stratum }) => [byKey.get(focal)?.subject, stratum] as const
    ),
    ...releaseLabels(labels, actorOf, "disputed").map(
      ({ focal, stratum }) =>
        [byKey.get(focal)?.subject, `${DISPUTED}${stratum}`] as const
    ),
  ]);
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
