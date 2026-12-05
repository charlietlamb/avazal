import type { CorpusRel } from "../../corpus";

export type Verdict =
  | "acceptable"
  | "demote"
  | "required"
  | "unreachable"
  | "twin";

export interface Adjudication {
  readonly from: string;
  readonly reason: string;
  readonly rel?: CorpusRel;
  readonly to: string;
  readonly verdict: Verdict;
}

const REGRESSION = [
  ["5100", "checkout", "CHECKOUT"],
  ["5101", "calendar", "CALENDAR"],
  ["5102", "warehouse", "WAREHOUSE"],
  ["5103", "captions", "CAPTIONS"],
] as const;

const pull = (group: string, area: string, n: number) =>
  `github:regression-${group}/${area}/pull/${group}${n}`;
const ticket = (key: string, group: string) => `linear:${key}-${group}1`;

const regression = REGRESSION.flatMap(([group, area, key]): Adjudication[] => [
  {
    verdict: "twin",
    from: pull(group, area, 3),
    to: pull(group, area, 4),
    reason:
      "The abandoned PR has the same title and body as the primary and is still open at the as-of time, so a message about one is about the other.",
  },
  {
    verdict: "acceptable",
    from: pull(group, area, 3),
    to: ticket(key, group),
    reason:
      "When it opens, the abandoned twin is a word-for-word attempt at the ticket; its closure is not visible yet.",
  },
  {
    verdict: "acceptable",
    from: pull(group, area, 5),
    to: ticket(key, group),
    reason:
      "The follow-up PR belongs to the primary work item; linking it to that ticket is a correct work-level link.",
  },
  {
    verdict: "acceptable",
    from: `github:regression-${group}/${area}/deployments/${group}`,
    to: ticket(key, group),
    reason:
      "The deploy ships the primary PR, which implements the ticket; same work item.",
  },
  {
    verdict: "demote",
    from: pull(group, area, 2),
    to: ticket(key, group),
    reason:
      "The companion PR adds instrumentation or progress display; it supports the work item but does not implement the ticket.",
  },
  {
    verdict: "required",
    rel: "refs",
    from: pull(group, area, 5),
    to: pull(group, area, 4),
    reason:
      "The PR body says 'Follow-up to <primary URL>'; the fixture has this refs edge but paired-suite drops it.",
  },
]);

const scenarios: Adjudication[] = [
  {
    verdict: "unreachable",
    from: "slack:T7102/C7102-field/1772496060.000000",
    to: "github:scenario-7102/field-map/pull/48",
    reason: "The gold PR is not visible in the as-of view.",
  },
  {
    verdict: "unreachable",
    from: "slack:T7108/C7108-team-west/1773014520.000000",
    to: "github:scenario-7108/invites/pull/95",
    reason: "The gold PR is not visible in the as-of view.",
  },
  {
    verdict: "acceptable",
    from: "slack:T7108/C7108-team-west/1773014520.000000",
    to: "linear:SIGN-28",
    reason:
      "The message restates the ticket ('without breaking pending links'); same work item as the gold PR.",
  },
  {
    verdict: "acceptable",
    from: "github:scenario-7108/invites/pull/95",
    to: "linear:SIGN-28",
    reason:
      "The PR verifies signatures against the prior key during rotation, which is how the ticket keeps pending links working.",
  },
  {
    verdict: "acceptable",
    from: "slack:T7103/C7103-shop/1772582580.000000",
    to: "linear:CART-79",
    reason:
      "The message describes the ticket's problem as well as the fix PR; the gold labels only the PR.",
  },
  {
    verdict: "acceptable",
    from: "slack:T7106/C7106-incident-room/1772841780.000000",
    to: "linear:SEARCH-401",
    reason:
      "The message is about the live incident the ticket tracks as well as the rollback PR.",
  },
  {
    verdict: "acceptable",
    from: "github:scenario-7106/search/pull/407",
    to: "linear:SEARCH-401",
    reason: "The rollback PR resolves the incident ticket.",
  },
  {
    verdict: "acceptable",
    from: "slack:T7107/C7107-forms/1772928240.000000",
    to: "linear:FORM-40",
    reason:
      "The message asks for the guidance FORM-40 tracks; same work item as the gold PR.",
  },
  {
    verdict: "acceptable",
    from: "slack:T7107/C7107-forms/1772928240.000000",
    to: "linear:FORM-33",
    reason: "'The address stays now' refers to the FORM-33 fix.",
  },
];

export const adjudications: readonly Adjudication[] = [
  ...regression,
  ...scenarios,
];

const pair = (from: string, to: string) => `${from}\n${to}`;
const pairs = (...verdicts: Verdict[]) =>
  new Set(
    adjudications
      .filter(({ verdict }) => verdicts.includes(verdict))
      .map(({ from, to }) => pair(from, to))
  );
const dropped = pairs("unreachable", "demote");
const required = pairs("required");
const acceptable = pairs("acceptable", "demote");
const twins = new Map(
  adjudications.flatMap(({ from, to, verdict }) =>
    verdict === "twin" ? [[from, to] as const] : []
  )
);

export const devGold = {
  keeps: (from: string, to: string) => !dropped.has(pair(from, to)),
  requires: (from: string, to: string) => required.has(pair(from, to)),
  acceptable: (from: string, to: string) => acceptable.has(pair(from, to)),
  twinOf: (subject: string) => twins.get(subject),
};
