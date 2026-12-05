import type { LinkRel } from "../../../../src/links/link";
import {
  type SubjectKind,
  subjectKind,
} from "../../../../src/links/subject-kind";

export type Level = "exact" | "work";

export interface Shape {
  readonly level: Level;
  readonly relation: LinkRel;
}

const fromPull = (target: SubjectKind, many: boolean): LinkRel => {
  if (target === "ticket") {
    return "implements";
  }
  return many ? "touches" : "refs";
};

const relationOf = (
  source: SubjectKind,
  target: SubjectKind,
  many: boolean
): LinkRel => {
  switch (source) {
    case "message":
      return many ? "touches" : "discusses";
    case "session":
      return "discusses";
    case "deploy":
      return "touches";
    case "commit":
      return "implements";
    case "pr":
      return fromPull(target, many);
    default:
      return "refs";
  }
};

const conversational = new Set<SubjectKind>(["message", "session"]);

export const shapeOf = (
  source: string,
  target: string,
  many: boolean
): Shape => {
  const from = subjectKind(source);
  return {
    relation: relationOf(from, subjectKind(target), many),
    level: conversational.has(from) ? "work" : "exact",
  };
};
