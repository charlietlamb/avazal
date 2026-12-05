import type { LinkInput } from "../../../src/links/link-input";
import { identifierBearing } from "../paired-context";

const COMMENT = /comment|review/u;

export const STRATA = [
  "commit",
  "pr-id",
  "pr-free",
  "comment-review",
  "deploy",
  "ticket",
  "chat-id",
  "chat-free",
  "session",
] as const;
export type Stratum = (typeof STRATA)[number];

const idOrFree = (focal: LinkInput, id: Stratum, free: Stratum) =>
  identifierBearing(focal) ? id : free;

export const stratumOf = (focal: LinkInput): Stratum => {
  if (focal.subject.startsWith("slack:")) {
    return idOrFree(focal, "chat-id", "chat-free");
  }
  if (focal.subject.startsWith("agent:")) {
    return "session";
  }
  if (COMMENT.test(focal.type)) {
    return "comment-review";
  }
  if (focal.type.includes("deploy")) {
    return "deploy";
  }
  if (focal.type.includes("commit")) {
    return "commit";
  }
  if (focal.type.includes("pull_request")) {
    return idOrFree(focal, "pr-id", "pr-free");
  }
  return "ticket";
};

const STRUCTURAL = new Set(["child_of", "contains", "ships"]);

export const GOLD_CLASSES = [
  "no-link",
  "structural-only",
  "mixed",
  "judgement-only",
] as const;
export type GoldClass = (typeof GOLD_CLASSES)[number];

export const goldClassOf = (gold: readonly { rel: string }[]): GoldClass => {
  const structural = gold.filter(({ rel }) => STRUCTURAL.has(rel)).length;
  if (gold.length === 0) {
    return "no-link";
  }
  if (structural === gold.length) {
    return "structural-only";
  }
  return structural ? "mixed" : "judgement-only";
};
