import type { CorpusRel } from "../../corpus";

type Verdict =
  | "acceptable"
  | "demote"
  | "promote"
  | "reattribute"
  | "relabel"
  | "required";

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

const repo = (group: string, area: string) =>
  `github:regression-${group}/${area}`;
const pull = (group: string, area: string, n: number) =>
  `${repo(group, area)}/pull/${group}${n}`;
const ticket = (key: string, group: string) => `linear:${key}-${group}1`;

const regression = REGRESSION.flatMap(([group, area, key]): Adjudication[] => [
  {
    verdict: "promote",
    rel: "implements",
    from: pull(group, area, 3),
    to: ticket(key, group),
    reason:
      "The focal is the PR's opening, an hour before its twin opens and seven before it closes: a word-for-word attempt at the ticket, with the same title as the primary, so it gets the primary's gold, in the primary's work item. The PR itself stays in its own decoy item, so picking it from any event after its closure is still an error. Raised by the linker errors #1297 reported and decided from the as-of text alone.",
  },
  {
    verdict: "acceptable",
    rel: "refs",
    from: pull(group, area, 4),
    to: pull(group, area, 3),
    reason:
      "At the primary PR's opening its twin has been open for an hour under the same title and is not closed for another six, so the as-of view holds two indistinguishable attempts at the ticket. Naming the twin there is not required, because the PR does not cite it, and not wrong: neutral as an exact refs, the relation that claims no more than that the two are related, and as a work pick, which claims only shared work. Raised by the #1298 audit and decided from the as-of text alone.",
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
  {
    verdict: "relabel",
    rel: "ships",
    from: `${repo(group, area)}/deployments/${group}`,
    to: pull(group, area, 4),
    reason:
      "The deployment's data.sha is the primary PR's mergeCommitSha, which the production resolver and benchmark v2 label ships; the fixture says touches. Raised by a question from the linker loop (#1297) and decided from the SHA join alone.",
  },
]);

const relay = "slack:T7108/C7108-team-west/1773014520.000000";
const REATTRIBUTED =
  "The PR opens a minute after the message, so it is not in the message's as-of view. The as-of rule gives the link to the later endpoint: the PR owns it, pointing back at the message with refs, the resolver's relation for a non-message source.";

const scenarios: Adjudication[] = [
  {
    verdict: "reattribute",
    rel: "refs",
    from: "slack:T7102/C7102-field/1772496060.000000",
    to: "github:scenario-7102/field-map/pull/48",
    reason: REATTRIBUTED,
  },
  {
    verdict: "reattribute",
    rel: "refs",
    from: relay,
    to: "github:scenario-7108/invites/pull/95",
    reason: REATTRIBUTED,
  },
  {
    verdict: "promote",
    rel: "discusses",
    from: relay,
    to: "linear:SIGN-28",
    reason:
      "The message restates the visible ticket ('keep accepting the previous signature until pending links expire'); it is the focal's gold now that the PR owns the link between them.",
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
const only = (...verdicts: Verdict[]) =>
  adjudications.filter(({ verdict }) => verdicts.includes(verdict));
const keys = (verdict: Verdict, withRel = false) =>
  new Set(
    only(verdict).map(({ from, to, rel }) =>
      withRel ? key(from, to, rel ?? "") : key(from, to)
    )
  );
const demoted = keys("demote");
const required = keys("required");
const acceptable = keys("acceptable", true);
const alternates = keys("acceptable");
const regolded = new Map(
  only("reattribute", "relabel").map((entry) => [
    key(entry.from, entry.to),
    entry,
  ])
);

export const devGold = {
  keeps: (from: string, to: string) => !demoted.has(key(from, to)),
  regold: <Link extends { fromSubject: string; rel: CorpusRel; to: string }>(
    link: Link
  ): Link => {
    const entry = regolded.get(key(link.fromSubject, link.to));
    if (!entry?.rel) {
      return link;
    }
    return entry.verdict === "reattribute"
      ? { ...link, fromSubject: link.to, to: link.fromSubject, rel: entry.rel }
      : { ...link, rel: entry.rel };
  },
  requires: (from: string, to: string) => required.has(key(from, to)),
  promoted: only("promote"),
  workOnly: (from: string) =>
    only("demote")
      .filter((entry) => entry.from === from)
      .map(({ to }) => to),
  neutral: (from: string, to: string, rel?: string) =>
    rel === undefined
      ? alternates.has(key(from, to))
      : acceptable.has(key(from, to, rel)),
};
