import { Effect, Option, Schema } from "effect";
import { LinkAssertion } from "../../schema/link";
import type { LinkModel } from "../model/link-model";
import { trusted } from "../model/trust";
import type { JudgedLink } from "./judged-links";

const CUED = "judge-cued";
const CUED_JOIN = 0.5;
const JOIN = 0.85;

const tierOf = (model: LinkModel, method: string, confidence: number) => {
  const rule = model.rules.find((row) => row.method === method);
  const bar = method === CUED ? CUED_JOIN : JOIN;
  return (rule && trusted(model, rule)) || confidence >= bar
    ? "auto"
    : "inferred";
};

export const judgedAssertions = (
  model: LinkModel,
  links: readonly JudgedLink[],
  linkerVersion: string
) =>
  Effect.map(
    Effect.forEach(links, (link) =>
      Schema.decodeUnknown(LinkAssertion)({
        ...link,
        op: "assert",
        tier: tierOf(model, link.method, link.confidence),
        linkerVersion,
        evidence: link.evidence.map((eventId) => ({ eventId })),
      }).pipe(Effect.option)
    ),
    (decoded) => decoded.flatMap(Option.toArray)
  );
