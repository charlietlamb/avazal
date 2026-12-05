import { worldOf } from "../../corpus";
import { v2Corpus } from "./corpus";
import { type GoldClass, goldClassOf } from "./gold-class";
import { releaseLabels, ruleOf } from "./release";
import type { V2Split } from "./spec";

export const DISPUTED = "disputed:";

export const v2Arena = (split: Exclude<V2Split, "confirm">) => {
  const { corpus, labels } = v2Corpus(split);
  const world = worldOf(corpus);
  const byKey = new Map(
    corpus.events.map(({ input }) => [input.idempotencyKey, input])
  );
  const headRefOf = new Map(
    corpus.events.flatMap(({ input }) =>
      input.type === "github.pull_request.opened" &&
      typeof input.data?.headRef === "string"
        ? [[input.subject, input.data.headRef] as const]
        : []
    )
  );
  const actorOf = (focal: string) => byKey.get(focal)?.actor;
  const released = [
    ...releaseLabels(labels, actorOf, "gold", ruleOf(split)).map((label) => ({
      label,
      family: label.stratum as string,
    })),
    ...releaseLabels(labels, actorOf, "disputed", ruleOf(split)).map(
      (label) => ({
        label,
        family: `${DISPUTED}${label.stratum}`,
      })
    ),
  ];
  const stratumOf = new Map<string, string>();
  const classes = new Map<string, GoldClass>();
  for (const { label, family } of released) {
    const input = byKey.get(label.focal);
    if (input) {
      stratumOf.set(input.subject, family);
      classes.set(
        input.subject,
        goldClassOf(label, input, (subject) => headRefOf.get(subject))
      );
    }
  }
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
    classOf: ({ subject }: { readonly subject: string }): GoldClass =>
      classes.get(subject) ?? "no-link",
  };
};
