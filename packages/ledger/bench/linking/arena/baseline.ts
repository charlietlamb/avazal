import { Effect } from "effect";
import type { Group } from "../../../src/links/candidates";
import type { Decision } from "../../../src/links/cascade";
import { LinkJudge } from "../../../src/links/judge";
import type { LinkInput } from "../../../src/links/link-input";
import { runLinker } from "../../../src/links/linker";
import { defaultPolicy, LinkPolicy } from "../../../src/links/policy";
import { threadRootOf } from "../../../src/links/structural";
import { decisionClass } from "../classes";
import frozen from "../results/frozen-confirm.json";
import { variantNamed } from "../variants";
import type { AsOfView, JevClient, LinkApproach } from "./contract";

const bars: Readonly<
  Record<string, { readonly retrieval: number; readonly judge: number }>
> = Object.fromEntries(
  Object.entries(frozen.classes).map(([cls, { twoKey }]) => [cls, twoKey])
);
const variant = variantNamed(frozen.variant);

export const twoKeyAccepts = (decision: Decision) => {
  const bar = bars[decisionClass(decision)];
  return (
    bar !== undefined &&
    !decision.unembedded &&
    decision.judge !== undefined &&
    decision.feature >= bar.retrieval &&
    decision.judge >= bar.judge
  );
};

export const baselineDecisions = (
  focal: LinkInput,
  view: AsOfView,
  jev: JevClient,
  shortlist: (group: Group) => boolean = () => true
) =>
  runLinker(view.events, {
    ...variant.linker,
    ablate: { ...variant.linker.ablate, identity: true },
    members: view.members,
    groupFilter: (group) =>
      group.source.subject === threadRootOf(focal) && shortlist(group),
  }).pipe(
    Effect.map(({ decisions }) =>
      decisions
        .filter(({ chosen }) => chosen)
        .map((decision) => ({
          level: "exact" as const,
          target: decision.target,
          relation: decision.rel,
          confidence: decision.final,
          evidence: [
            `stage:${decision.stage}`,
            `two-key:${twoKeyAccepts(decision) ? "pass" : "fail"}`,
          ],
        }))
    ),
    Effect.provideService(LinkJudge, jev),
    Effect.provideService(LinkPolicy, { ...defaultPolicy, ...variant.policy }),
    Effect.withSpan("Arena.baseline")
  );

export const baseline: LinkApproach = {
  name: "baseline",
  version: `${frozen.variant}@${frozen.judge}`,
  decide: (focal, view, jev) => baselineDecisions(focal, view, jev),
};
