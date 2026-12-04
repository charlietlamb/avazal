import type { Rng } from "./prng";
import type {
  PrEvidence,
  SessionEvidence,
  Spec,
  ThreadEvidence,
  ThreadSpec,
} from "./spec-types";

type Weights<T> = readonly (readonly [T, number])[];

const THREAD_EVIDENCE: Weights<ThreadEvidence> = [
  ["paraphrase", 27],
  ["paraphrase-people", 16],
  ["none", 4],
  ["key", 20],
  ["url", 14],
  ["pr-number", 14],
  ["caption-number", 5],
];
const PR_EVIDENCE: Weights<PrEvidence> = [
  ["closing-word", 25],
  ["url", 8],
  ["key", 12],
  ["branch-key", 20],
  ["paraphrase", 22],
  ["paraphrase-people", 13],
];
const SESSION_EVIDENCE: Weights<SessionEvidence> = [
  ["session-payload", 35],
  ["branch", 25],
  ["url", 10],
  ["paraphrase", 30],
];
export const MENTIONS = new Set<ThreadEvidence>(["url", "key", "pr-number"]);

export const prEvidences = (rng: Rng, count: number) =>
  Array.from({ length: count }, () => rng.weighted(PR_EVIDENCE));

export const threadSpec = (
  rng: Rng,
  evidence: ThreadEvidence,
  extra: Partial<ThreadSpec> = {}
): ThreadSpec => {
  const long = rng.chance(0.05);
  const merged = {
    evidence,
    long,
    replyOnly: MENTIONS.has(evidence) && rng.chance(0.3),
    replies: long ? rng.range(10, 30) : rng.range(1, 8),
    ...extra,
  };
  return merged.replyOnly || merged.hedge
    ? { ...merged, replies: Math.max(2, merged.replies) }
    : merged;
};

const feasible = (
  evidence: ThreadEvidence,
  ticket: boolean,
  prs: number
): ThreadEvidence => {
  const needsPr = evidence === "pr-number" || evidence === "caption-number";
  return (evidence === "key" && !ticket) || (needsPr && prs === 0)
    ? "paraphrase"
    : evidence;
};

const categoryOf = (spec: Pick<Spec, "prEvidence" | "ticket" | "threads">) => {
  if (spec.threads.some(({ long }) => long)) {
    return "long-thread";
  }
  if (spec.threads.some(({ replyOnly }) => replyOnly)) {
    return "reply-only-mention";
  }
  if (spec.prEvidence.length === 0) {
    return "ticket-only";
  }
  if (spec.prEvidence.length > 1) {
    return "multi-pr";
  }
  return spec.ticket ? "single-pr" : "pr-only";
};

export const rollSpec = (
  rng: Rng,
  t0: number,
  over: Partial<Spec> = {}
): Spec => {
  const prEvidence =
    over.prEvidence ??
    prEvidences(
      rng,
      rng.weighted([
        [0, 5],
        [1, 60],
        [2, 26],
        [3, 9],
      ])
    );
  const ticket = over.ticket ?? (prEvidence.length === 0 || rng.chance(0.85));
  const threads =
    over.threads ??
    Array.from(
      {
        length: rng.weighted([
          [0, 15],
          [1, 55],
          [2, 30],
        ]),
      },
      () =>
        threadSpec(
          rng,
          feasible(rng.weighted(THREAD_EVIDENCE), ticket, prEvidence.length)
        )
    );
  return {
    t0,
    ticket,
    prEvidence,
    threads,
    category: categoryOf({ prEvidence, ticket, threads }),
    decoy: false,
    session:
      prEvidence.length > 0 && rng.chance(0.3)
        ? rng.weighted(SESSION_EVIDENCE)
        : undefined,
    ...over,
  };
};
