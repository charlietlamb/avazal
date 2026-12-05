import { Effect } from "effect";
import { cascade, type Decision } from "../../../../src/links/cascade";
import { LinkJudge } from "../../../../src/links/judge";
import { defaultPolicy, LinkPolicy } from "../../../../src/links/policy";
import { priorStacker, priorWeights } from "../../../../src/links/scorer";
import { baselineDecisions, baselineGroups } from "../../arena/baseline";
import type { LinkApproach, LinkDecision } from "../../arena/contract";
import { variantNamed } from "../../variants";
import { evaluate } from "../agentic";
import { variants as contextVariants } from "../context";
import { exactJudge, workJudge } from "../judge";
import { judgeVariants } from "../retrieval/arena-approach";
import { indexFor } from "../retrieval/embeddings";
import { embeddingTexts, snapshotOf } from "../retrieval/shortlist";
import { structure } from "../structure";
import { listwise } from "./listwise";

const BASELINE = "semantic+manifest+judgeall";

const everyCandidate = (decisions: readonly Decision[]): LinkDecision[] =>
  decisions.map((decision) => ({
    level: "exact",
    target: decision.target,
    relation: decision.rel,
    confidence: decision.final,
    ...(decision.chosen ? {} : { abstain: true }),
    evidence: [
      `stage:${decision.stage}`,
      `judge:${decision.judge ?? "none"}`,
      `feature:${decision.feature.toFixed(4)}`,
      `kind:${decision.kind}`,
    ],
  }));

const baselineTraced: LinkApproach = {
  name: "baseline-traced",
  version: BASELINE,
  decide: (focal, view, jev) =>
    Effect.gen(function* () {
      const { groups } = yield* baselineGroups(focal, view);
      const variant = variantNamed(BASELINE);
      const policy = { ...defaultPolicy, ...variant.policy };
      const { decisions } = yield* cascade(groups, {
        weights: priorWeights,
        stacker: variant.linker.stacker ?? priorStacker,
        policy,
        judge: true,
        groupsPerCall: 1,
        shape: variant.linker.judgeShape,
        batchMargin: 0.3,
        concurrency: 8,
      }).pipe(
        Effect.provideService(LinkJudge, jev),
        Effect.provideService(LinkPolicy, policy)
      );
      return everyCandidate(decisions);
    }),
};

const retrievalArm = (name: string): LinkApproach => ({
  name,
  version: "1",
  decide: (focal, view, jev) =>
    indexFor("small", embeddingTexts(snapshotOf(focal, view.events))).pipe(
      Effect.flatMap(({ vectors }) => {
        const arm = judgeVariants(
          new Map([["small", vectors]]),
          (f, v, j, ranked) => baselineDecisions(f, v, j, ranked, BASELINE)
        ).find((candidate) => candidate.name === name);
        return arm
          ? arm.decide(focal, view, jev)
          : Effect.die(new Error(`unknown retrieval arm ${name}`));
      })
    ),
});

const judgeBoth: LinkApproach = {
  name: "judge-work-rich+exact-balanced",
  version: "1",
  decide: (focal, view, jev) =>
    Effect.all([
      workJudge.decide(focal, view, jev),
      exactJudge.decide(focal, view, jev),
    ]).pipe(Effect.map(([work, exact]) => [...work, ...exact])),
};

const agentic = (
  arm: "static" | "cascade",
  policy?: { bandLow: number; maxLookups: number }
): LinkApproach => ({
  name: `agentic-${arm}`,
  version: "1",
  decide: (focal, view, jev) =>
    evaluate(arm, focal, view, jev, policy && { ...policy, repeat: 0 }).pipe(
      Effect.map(({ decisions }) => decisions)
    ),
});

export const variants: Readonly<Record<string, LinkApproach>> = {
  baseline: baselineTraced,
  "retrieval-dense5": retrievalArm("retrieval-dense@5"),
  "structure-flat": structure("flat"),
  "structure-full-exact": structure("full-exact"),
  "structure-always-review": structure("collective-always-review"),
  "judge-pairwise": judgeBoth,
  "agentic-static": agentic("static"),
  "agentic-cascade": agentic("cascade", { bandLow: 0.2, maxLookups: 3 }),
  "context-plain": contextVariants.plain,
  "context-work-card": contextVariants["work-card"],
  listwise: listwise(),
  "listwise-companion": listwise(undefined, true),
};

export default baselineTraced;
