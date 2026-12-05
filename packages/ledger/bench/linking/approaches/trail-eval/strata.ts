import type { LinkInput } from "../../../../src/links/link-input";
import { identifierBearing } from "../../paired-context";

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
