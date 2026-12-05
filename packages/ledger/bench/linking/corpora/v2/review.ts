import { existsSync, readFileSync } from "node:fs";
import { Schema } from "effect";
import { GoldEdge, type Label } from "./label";
import type { V2Split } from "./spec";

const Blind = Schema.Struct({
  focal: Schema.String,
  verdict: Schema.Literal("link", "none", "ask"),
  targets: Schema.Array(GoldEdge),
  model: Schema.String,
  why: Schema.optional(Schema.String),
});
export type Blind = typeof Blind.Type;

const Decision = Schema.Struct({
  focal: Schema.String,
  verdict: Schema.Literal("link", "none", "ask"),
  links: Schema.Array(GoldEdge),
  by: Schema.String,
});
export type Decision = typeof Decision.Type;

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

const PR_OPENED = /^pr-\d+-opened$/u;

const edgeKeys = (edges: readonly GoldEdge[]) =>
  new Set(edges.map(({ to, rel }) => `${to}\n${rel}`));

export const judged = (label: Label) => {
  if (!PR_OPENED.test(label.focal)) {
    return { verdict: label.verdict, links: label.links };
  }
  const links = label.links.filter(({ rel }) => rel === "implements");
  return { verdict: links.length > 0 ? "link" : "none", links };
};

export const agrees = (label: Label, blind: Blind) => {
  const { verdict, links } = judged(label);
  const gold = edgeKeys(links);
  const picked = edgeKeys(blind.targets);
  return (
    verdict === blind.verdict &&
    gold.size === picked.size &&
    [...picked].every((key) => gold.has(key))
  );
};

const needsBlind = (label: Label) =>
  label.source === "generator" ||
  (PR_OPENED.test(label.focal) && judged(label).links.length > 0);

export const checkDecision = (
  decision: Decision,
  visibleBefore: (target: string, focal: string) => boolean
) => {
  const linked = decision.links.length > 0;
  if (linked !== (decision.verdict === "link")) {
    throw new Error(
      `adjudication of ${decision.focal}: verdict ${decision.verdict} with ${decision.links.length} links`
    );
  }
  const unseen = decision.links.filter(
    ({ to }) => !visibleBefore(to, decision.focal)
  );
  if (unseen.length > 0) {
    throw new Error(
      `adjudication of ${decision.focal}: ${unseen.map(({ to }) => to).join(", ")} not visible as of the focal`
    );
  }
  return decision;
};

export const applyReview = (
  labels: readonly Label[],
  blinds: readonly (readonly Blind[])[],
  decisions: readonly Decision[],
  visibleBefore: (target: string, focal: string) => boolean
): Label[] => {
  const byFocal = blinds.map(
    (file) => new Map(file.map((blind) => [blind.focal, blind]))
  );
  const decided = new Map(
    decisions.map((decision) => [
      decision.focal,
      checkDecision(decision, visibleBefore),
    ])
  );
  return labels.map((label): Label => {
    const decision = decided.get(label.focal);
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
    const seen = byFocal.flatMap((file) => file.get(label.focal) ?? []);
    if (label.status !== "gold") {
      return label;
    }
    if (seen.length < byFocal.length && needsBlind(label)) {
      return {
        ...label,
        status: "disputed",
        note: `blind labels from ${seen.length} of ${byFocal.length} families`,
      };
    }
    if (seen.length === 0) {
      return label;
    }
    const against = seen.filter((blind) => !agrees(label, blind));
    if (against.length > 0) {
      return {
        ...label,
        status: "disputed",
        note: against
          .map(
            ({ model, verdict, targets, why }) =>
              `${model}: ${verdict} ${targets.map(({ to, rel }) => `${rel} ${to}`).join(", ")} (${why ?? ""})`
          )
          .join("; "),
      };
    }
    return label.source === "generator"
      ? {
          ...label,
          source: "generator+llm",
          confidence: label.verdict === "ask" ? 0.8 : 0.95,
        }
      : label;
  });
};

export const reviewed = (
  split: V2Split,
  labels: readonly Label[],
  models: readonly string[],
  visibleBefore: (target: string, focal: string) => boolean
) =>
  applyReview(
    labels,
    models.map((model) =>
      readArray(Blind, new URL(`blind-${model}.json`, labelsDir(split)))
    ),
    readArray(Decision, new URL("adjudication.json", labelsDir(split))),
    visibleBefore
  );
