import { DAY } from "./clock";
import { earlier, grow, single } from "./grow";
import { cloneThread } from "./noise";
import { threadSpec } from "./spec";
import type { Org, Out, PrFacts } from "./types";

const GENERIC_BRANCHES = [
  "hotfix",
  "cleanup",
  "fix-tests",
  "patch",
  "tmp-fix",
  "refactor",
  "bugfix",
  "wip-changes",
];

type Builder = (org: Org, out: Out, t0: number, orgs: readonly Org[]) => void;

export const BUILDERS = {
  plain: (org, out, t0) => grow(org, out, t0),
  "same-pr-number": (org, out, t0) => {
    const { rng } = org;
    const [pr] = grow(org, out, t0, {
      prEvidence: single(org),
      threads: [threadSpec(rng, "pr-number")],
    }).prs as [PrFacts];
    grow(org, out, t0 + rng.range(-9, 9) * DAY, {
      category: "same-pr-number",
      decoy: true,
      prEvidence: single(org),
      forcePr: {
        number: pr.number,
        repo: rng.pick(org.repos.filter(({ full }) => full !== pr.repo.full)),
      },
    });
  },
  "recycled-branch": (org, out, t0) => {
    const branch = org.rng.pick(GENERIC_BRANCHES);
    const first = grow(org, out, t0, { branch, prEvidence: single(org) });
    grow(org, out, first.end + org.rng.range(14, 60) * DAY, {
      branch,
      category: "recycled-branch",
      decoy: true,
      prEvidence: single(org),
      forcePr: { repo: (first.prs[0] as PrFacts).repo },
    });
  },
  "overlapping-tickets": (org, out, t0) => {
    const { rng } = org;
    const { concept } = grow(org, out, t0, {
      ticket: true,
      prEvidence: single(org),
      threads: [threadSpec(rng, "paraphrase")],
    });
    grow(
      org,
      out,
      t0 + rng.range(-5, 5) * DAY,
      { category: "overlapping-tickets", decoy: true, ticket: true },
      { concept, vary: rng.pick(["change", "scope"] as const) }
    );
  },
  "hedged-mention": (org, out, t0) => {
    const { rng } = org;
    const hedge = earlier(org, rng.chance(0.5) ? "number" : "key");
    const evidence = rng.weighted([
      ["paraphrase", 50],
      ["key", 25],
      ["url", 25],
    ] as const);
    grow(
      org,
      out,
      t0,
      hedge
        ? {
            category: "hedged-mention",
            decoy: true,
            ticket: true,
            threads: [threadSpec(rng, evidence, { hedge })],
          }
        : {}
    );
  },
  "two-tickets": (org, out, t0) => {
    const twoKey = earlier(org, "key");
    grow(
      org,
      out,
      t0,
      twoKey
        ? {
            category: "two-tickets",
            decoy: true,
            ticket: true,
            threads: [threadSpec(org.rng, "key", { twoKey, replyOnly: false })],
          }
        : {}
    );
  },
  "stale-ticket": (org, out, t0) => {
    const { concept } = grow(org, out, t0, {
      ticket: true,
      prEvidence: single(org),
      threads: [threadSpec(org.rng, "paraphrase")],
    });
    grow(
      org,
      out,
      t0 - org.rng.range(90, 200) * DAY,
      {
        category: "stale-ticket",
        decoy: true,
        ticket: true,
        prEvidence: single(org),
        threads: [],
        session: undefined,
      },
      { concept, vary: "scope" }
    );
  },
  "cross-org-twin": (org, out, t0, orgs) => {
    const { rng } = org;
    const evidence = rng.weighted([
      ["paraphrase", 40],
      ["key", 30],
      ["url", 30],
    ] as const);
    const { threads } = grow(org, out, t0, {
      ticket: true,
      prEvidence: single(org),
      threads: [threadSpec(rng, evidence, { replyOnly: false })],
    });
    cloneThread(
      rng.pick(orgs.filter((other) => other !== org)),
      out,
      threads[0] ?? []
    );
  },
} satisfies Record<string, Builder>;

export const PLAN: readonly (readonly [keyof typeof BUILDERS, number])[] = [
  ["plain", 70],
  ["same-pr-number", 4],
  ["recycled-branch", 4],
  ["overlapping-tickets", 6],
  ["hedged-mention", 4],
  ["two-tickets", 4],
  ["stale-ticket", 5],
  ["cross-org-twin", 3],
];
