import { findMentions } from "../../../../src/links/mentions";
import type { FixtureEvent } from "../../../fixtures/fixture-event";
import { prSubject } from "../avazal/events";
import type { GoldEdge, Label } from "./label";

export const GOLD_CLASSES = [
  "no-link",
  "structural-only",
  "mixed",
  "judgement-only",
] as const;
export type GoldClass = (typeof GOLD_CLASSES)[number];

const JOIN_RELS: ReadonlySet<string> = new Set([
  "contains",
  "child_of",
  "ships",
]);

const named = (input: FixtureEvent["input"]) =>
  new Set(
    findMentions(
      [["text", `${input.title ?? ""}\n${input.text ?? ""}`]],
      false
    ).map(({ target }) =>
      typeof target === "number" ? prSubject(target) : target
    )
  );

export const goldClassOf = (
  { links }: Label,
  input: FixtureEvent["input"],
  headRefOf: (subject: string) => string | undefined
): GoldClass => {
  if (links.length === 0) {
    return "no-link";
  }
  const names = named(input);
  const join = ({ to, rel }: GoldEdge) =>
    JOIN_RELS.has(rel) ||
    names.has(to) ||
    (rel === "refs" &&
      input.type === "github.pull_request.opened" &&
      headRefOf(to) !== undefined &&
      headRefOf(to) === input.data?.baseRef);
  const joined = links.filter(join).length;
  if (joined === links.length) {
    return "structural-only";
  }
  return joined === 0 ? "judgement-only" : "mixed";
};
