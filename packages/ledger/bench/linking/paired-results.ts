import type { Group } from "../../src/links/candidates";
import type { CallRecord } from "../../src/links/cascade";
import {
  fitStacker,
  type StackerWeights,
  stackOf,
} from "../../src/links/scorer";
import { subjectKind } from "../../src/links/subject-kind";
import { calibration } from "./calibration";
import { scenarioFamily } from "./corpora/synthetic/scenarios";
import type { World } from "./corpus";
import { costReport } from "./cost";
import { scoreBar, scoreVerdict } from "./gates";
import { identifierBearing, isSlack } from "./paired-context";
import type { cueScores } from "./paired-judge";
import { clopperLower, ratio } from "./tally";
import { edgeKey } from "./truth";

type Score = ReturnType<typeof cueScores>[number];
interface RuleConfig {
  readonly bar?: number;
  readonly platt?: StackerWeights;
}
export type ArmConfig = Readonly<Record<string, RuleConfig>>;
export interface Observation {
  readonly allowMany?: boolean;
  readonly group: Group;
  readonly scores: readonly Score[];
}

const producerAndPair = (source: string, target: string) => {
  const kind = subjectKind(source);
  return `${source.split(":", 1)[0]} · ${kind === "message" ? "thread" : kind}→${subjectKind(target)}`;
};
const ruleOf = (source: string, target: string, rel: string) =>
  `${producerAndPair(source, target)} · ${rel}`;
const keyOf = (source: string, target: string) => edgeKey(source, "", target);
const ruleOfLabel = ({ source, to, rel }: World["truth"]["links"][number]) =>
  ruleOf(source, to, rel);

const groupRows = (observations: readonly Observation[], world: World) => {
  const rows = observations.flatMap(({ group, scores, allowMany }) => {
    const sorted = [...scores].sort((a, b) => b.p - a.p);
    const kept = allowMany ? sorted : sorted.slice(0, 1);
    return kept.map(({ target, rel, p }) => {
      const source = group.source.subject;
      return {
        source,
        target,
        rel,
        p,
        org: group.orgId,
        rule: ruleOf(source, target, rel),
        ok: world.truth.edge(source, rel, target),
      };
    });
  });
  return [
    ...Map.groupBy(rows, ({ source, rel, target }) =>
      edgeKey(source, rel, target)
    ).values(),
  ].flatMap((duplicates) => duplicates.sort((a, b) => b.p - a.p).slice(0, 1));
};

const fitRule = (rows: ReturnType<typeof groupRows>): RuleConfig => {
  if (!(rows.some(({ ok }) => ok) && rows.some(({ ok }) => !ok))) {
    return {};
  }
  const platt = fitStacker(
    rows.map(({ p, ok }) => ({ feature: p, judge: 0.5, label: ok }))
  );
  return {
    platt,
    bar: scoreBar(rows.map(({ p, ok }) => ({ p: stackOf(platt, p, 0.5), ok }))),
  };
};

export const fitArm = (
  observations: readonly Observation[],
  world: World
): ArmConfig =>
  Object.fromEntries(
    [...Map.groupBy(groupRows(observations, world), ({ rule }) => rule)].map(
      ([rule, rows]) => [rule, fitRule(rows)]
    )
  );

const measure = (picks: ReadonlySet<string>, gold: ReadonlySet<string>) => {
  const correct = [...picks].filter((key) => gold.has(key)).length;
  return {
    correct,
    predicted: picks.size,
    labelled: gold.size,
    precision: picks.size ? ratio(correct, picks.size) : null,
    recall: gold.size ? ratio(correct, gold.size) : null,
    precisionLower95:
      picks.size === 0 ? null : clopperLower(correct, picks.size),
  };
};

export const summarizeArm = (
  observations: readonly Observation[],
  world: World,
  calls: readonly CallRecord[],
  config: ArmConfig | undefined
) => {
  const rows = groupRows(observations, world);
  const orgOf = new Map(
    world.inputs.map((input) => [input.subject, input.organizationId])
  );
  const categories = Map.groupBy(
    world.set.workItems,
    ({ category }) => category
  );
  const candidates = observations.flatMap(({ group }) =>
    group.candidates.map(({ target }) => ({
      source: group.source.subject,
      target: target.subject,
      org: group.orgId,
      rule: producerAndPair(group.source.subject, target.subject),
    }))
  );
  const itemOf = (source: string, target: string) => {
    const owners = world.truth.itemsOf(target);
    const [owner] = owners;
    return owners.size === 1 && owner !== undefined
      ? keyOf(source, owner)
      : keyOf(source, `unmapped:${target}`);
  };
  const report = (
    orgs: ReadonlySet<string>,
    rule?: string,
    sources?: ReadonlySet<string>
  ) => {
    const inScope = (org: string, source: string) =>
      orgs.has(org) && (!sources || sources.has(source));
    const labels = world.truth.links.filter(
      (label) =>
        inScope(orgOf.get(label.source) ?? "", label.source) &&
        (!rule || ruleOfLabel(label) === rule)
    );
    const relevant = rows.filter(
      (row) => inScope(row.org, row.source) && (!rule || row.rule === rule)
    );
    const proposed = relevant.filter(({ p }) => p >= 0.5);
    const gold = new Set(
      labels.map(({ source, to, rel }) => edgeKey(source, rel, to))
    );
    const endpoints = new Set(
      labels.map(({ source, to }) => keyOf(source, to))
    );
    const items = new Set(
      labels.map(({ source, workItem }) => keyOf(source, workItem))
    );
    const scopedCandidates = candidates.filter(
      ({ org, source, rule: candidatesRule }) =>
        inScope(org, source) &&
        (!rule || rule.startsWith(`${candidatesRule} ·`))
    );
    const shortlisted = measure(
      new Set(
        scopedCandidates.map(({ source, target }) => keyOf(source, target))
      ),
      endpoints
    );
    const shortlistedItems = measure(
      new Set(
        scopedCandidates.map(({ source, target }) => itemOf(source, target))
      ),
      items
    );
    const calibrated = relevant.flatMap(({ p, ok, rule: name }) => {
      const fitted = config?.[name]?.platt;
      return fitted ? [{ p: stackOf(fitted, p, 0.5), ok }] : [];
    });
    const verdict = rule ? scoreVerdict(config?.[rule]?.bar, calibrated) : null;
    return {
      shortlist: {
        retrieved: shortlisted.correct,
        labelled: shortlisted.labelled,
        recall: shortlisted.recall,
      },
      workItemShortlist: {
        retrieved: shortlistedItems.correct,
        labelled: shortlistedItems.labelled,
        recall: shortlistedItems.recall,
      },
      exact: measure(
        new Set(
          proposed.map(({ source, rel, target }) =>
            edgeKey(source, rel, target)
          )
        ),
        gold
      ),
      target: measure(
        new Set(proposed.map(({ source, target }) => keyOf(source, target))),
        endpoints
      ),
      workItem: measure(
        new Set(proposed.map(({ source, target }) => itemOf(source, target))),
        items
      ),
      rawEce: relevant.length
        ? calibration(relevant.map(({ p, ok }) => ({ p, label: ok }))).ece
        : null,
      plattEce: calibrated.length
        ? calibration(calibrated.map(({ p, ok }) => ({ p, label: ok }))).ece
        : null,
      calibrationN: { raw: relevant.length, platt: calibrated.length },
      gate: rule
        ? {
            eligible: relevant.length,
            frozen: verdict && {
              bar: verdict.bar,
              n: verdict.n,
              correct: verdict.correct,
              lower: verdict.lower,
              passes: verdict.passes,
            },
          }
        : null,
      ...(rule || sources
        ? {}
        : {
            cost: costReport(
              calls.filter((call) => orgs.has(call.orgId)),
              world.inputs.filter((input) => orgs.has(input.organizationId)),
              world.truth,
              "test"
            ).corpus,
          }),
    };
  };
  const rules = [
    ...new Set([
      ...world.truth.links.map(ruleOfLabel),
      ...rows.map(({ rule }) => rule),
    ]),
  ].sort();
  const all = new Set(world.inputs.map(({ organizationId }) => organizationId));
  const families = Map.groupBy(world.set.workItems, ({ category }) =>
    scenarioFamily(category)
  );
  const idGroups = Map.groupBy(world.inputs.filter(isSlack), (input) =>
    identifierBearing(input) ? "ID-bearing" : "ID-free"
  );
  return {
    overall: report(all),
    slackByIdentifier: Object.fromEntries(
      [...idGroups].map(([kind, messages]) => [
        kind,
        report(all, undefined, new Set(messages.map(({ subject }) => subject))),
      ])
    ),
    rules: Object.fromEntries(rules.map((rule) => [rule, report(all, rule)])),
    families: Object.fromEntries(
      [...families].map(([family, items]) => [
        family,
        report(new Set(items.map(({ orgId }) => orgId))),
      ])
    ),
    scenarios: Object.fromEntries(
      [...categories].map(([category, items]) => {
        const orgs = new Set(items.map(({ orgId }) => orgId));
        const relevant = new Set([
          ...world.truth.links
            .filter(({ source }) => orgs.has(orgOf.get(source) ?? ""))
            .map(ruleOfLabel),
          ...rows.filter(({ org }) => orgs.has(org)).map(({ rule }) => rule),
        ]);
        return [
          category,
          {
            ...report(orgs),
            rules: Object.fromEntries(
              [...relevant].map((rule) => [rule, report(orgs, rule)])
            ),
          },
        ];
      })
    ),
  };
};
