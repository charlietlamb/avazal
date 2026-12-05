import type { CorpusRel } from "../../corpus";

type Verdict = "acceptable" | "demote" | "promote" | "required" | "unreachable";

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
    verdict: "promote",
    rel: "implements",
    from: pull(group, area, 3),
    to: ticket(key, group),
    reason:
      "The focal is the PR's opening, an hour before its twin opens and seven before it closes: a word-for-word attempt at the ticket, with the same title as the primary, so it gets the primary's gold, in the primary's work item. The PR itself stays in its own decoy item, so picking it from any later event is still an error. Raised by the linker errors #1297 reported and decided from the as-of text alone.",
  },
  {
    verdict: "demote",
    from: pull(group, area, 2),
    to: ticket(key, group),
    reason:
      "The companion PR adds instrumentation or progress display. It belongs to the work item but does not implement the ticket, so the exact edge is dropped and the work item stays gold.",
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

const relay = "slack:T7108/C7108-team-west/1773014520.000000";

const scenarios: Adjudication[] = [
  {
    verdict: "unreachable",
    from: "slack:T7102/C7102-field/1772496060.000000",
    to: "github:scenario-7102/field-map/pull/48",
    reason: "The gold PR is not visible in the as-of view.",
  },
  {
    verdict: "unreachable",
    from: relay,
    to: "github:scenario-7108/invites/pull/95",
    reason: "The gold PR is not visible in the as-of view.",
  },
  {
    verdict: "promote",
    rel: "discusses",
    from: relay,
    to: "linear:SIGN-28",
    reason:
      "The message restates the visible ticket ('keep accepting the previous signature until pending links expire'); it replaces the unreachable PR as the focal's gold.",
  },
  {
    verdict: "acceptable",
    rel: "implements",
    from: "github:scenario-7108/invites/pull/95",
    to: "linear:SIGN-28",
    reason:
      "The PR verifies signatures against the prior key during rotation, which is how the ticket keeps pending links working.",
  },
  {
    verdict: "acceptable",
    rel: "discusses",
    from: "slack:T7103/C7103-shop/1772582580.000000",
    to: "linear:CART-79",
    reason:
      "The message describes the ticket's problem as well as the fix PR; the gold labels only the PR.",
  },
  {
    verdict: "acceptable",
    rel: "discusses",
    from: "slack:T7106/C7106-incident-room/1772841780.000000",
    to: "linear:SEARCH-401",
    reason:
      "The message is about the live incident the ticket tracks as well as the rollback PR.",
  },
  {
    verdict: "acceptable",
    rel: "implements",
    from: "github:scenario-7106/search/pull/407",
    to: "linear:SEARCH-401",
    reason: "The rollback PR remediates the incident ticket.",
  },
  {
    verdict: "acceptable",
    rel: "discusses",
    from: "slack:T7107/C7107-forms/1772928240.000000",
    to: "linear:FORM-40",
    reason:
      "The message asks for the guidance FORM-40 tracks; same work item as the gold PR.",
  },
];

export const adjudications: readonly Adjudication[] = [
  ...regression,
  ...scenarios,
];

const key = (...parts: string[]) => parts.join("\n");
const keys = (verdict: Verdict, withRel = false) =>
  new Set(
    adjudications
      .filter((entry) => entry.verdict === verdict)
      .map(({ from, to, rel }) =>
        withRel ? key(from, to, rel ?? "") : key(from, to)
      )
  );
const unreachable = keys("unreachable");
const demoted = keys("demote");
const required = keys("required");
const acceptable = keys("acceptable", true);

export const devGold = {
  keeps: (from: string, to: string) =>
    !(unreachable.has(key(from, to)) || demoted.has(key(from, to))),
  requires: (from: string, to: string) => required.has(key(from, to)),
  promoted: adjudications.filter(({ verdict }) => verdict === "promote"),
  workOnly: (from: string) =>
    adjudications
      .filter((entry) => entry.verdict === "demote" && entry.from === from)
      .map(({ to }) => to),
  neutral: (from: string, to: string, rel: string) =>
    acceptable.has(key(from, to, rel)),
};
