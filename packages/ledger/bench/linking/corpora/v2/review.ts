import { existsSync, readFileSync } from "node:fs";
import { Schema } from "effect";
import { GoldEdge, type Label } from "./label";
import type { V2Split } from "./spec";

const Blind = Schema.Struct({
  focal: Schema.String,
  verdict: Schema.Literal("link", "none", "ask"),
  targets: Schema.Array(Schema.String),
  model: Schema.String,
  why: Schema.optional(Schema.String),
});
type Blind = typeof Blind.Type;

const Decision = Schema.Struct({
  focal: Schema.String,
  verdict: Schema.Literal("link", "none", "ask"),
  links: Schema.Array(GoldEdge),
  by: Schema.String,
});

export const labelsDir = (split: V2Split) =>
  new URL(
    split === "dev" ? "labels/" : `held/${split}/labels/`,
    import.meta.url
  );

const readArray = <A, I>(
  schema: Schema.Schema<A, I>,
  url: URL
): readonly A[] =>
  existsSync(url)
    ? Schema.decodeUnknownSync(Schema.parseJson(Schema.Array(schema)))(
        readFileSync(url, "utf8")
      )
    : [];

const blindFile = (split: V2Split, model: string) =>
  new URL(`blind-${model}.json`, labelsDir(split));
const adjudicationFile = (split: V2Split) =>
  new URL("adjudication.json", labelsDir(split));

const sameTargets = (label: Label, blind: Blind) => {
  const gold = new Set(label.links.map(({ to }) => to));
  return (
    gold.size === blind.targets.length &&
    blind.targets.every((target) => gold.has(target))
  );
};

const agrees = (label: Label, blind: Blind) =>
  label.verdict === blind.verdict &&
  (label.verdict !== "link" || sameTargets(label, blind));

export const reviewed = (
  split: V2Split,
  labels: readonly Label[],
  models: readonly string[]
): Label[] => {
  const blinds = models.map(
    (model) =>
      new Map(
        readArray(Blind, blindFile(split, model)).map((b) => [b.focal, b])
      )
  );
  const decisions = new Map(
    readArray(Decision, adjudicationFile(split)).map((d) => [d.focal, d])
  );
  return labels.map((label): Label => {
    const decision = decisions.get(label.focal);
    if (decision) {
      return {
        ...label,
        verdict: decision.verdict,
        links: decision.links,
        source: "adjudicated",
        confidence: 1,
        status: "gold",
        note: `adjudicated by ${decision.by}`,
      };
    }
    const seen = blinds.flatMap((byFocal) => byFocal.get(label.focal) ?? []);
    if (
      label.source === "structural" ||
      seen.length === 0 ||
      label.status === "disputed"
    ) {
      return label;
    }
    const against = seen.filter((blind) => !agrees(label, blind));
    return against.length === 0
      ? {
          ...label,
          source: "generator+llm",
          confidence: label.verdict === "ask" ? 0.8 : 0.95,
        }
      : {
          ...label,
          status: "disputed",
          note: against
            .map(
              ({ model, verdict, targets, why }) =>
                `${model}: ${verdict} ${targets.join(" ")} (${why ?? ""})`
            )
            .join("; "),
        };
  });
};
