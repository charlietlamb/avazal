import { bridgeTiers } from "../../schema/tier";
import type { LinkModel } from "../model/link-model";
import { behaviourOf, canonical } from "../model/relations";
import { roleOf } from "../model/roles";
import type { Names } from "../model/rows";
import type { Rule } from "../model/rule";
import { trusted } from "../model/trust";
import type { Candidate, Evidence, Extraction, Found } from "./extraction";
import { type Joined, joins } from "./join";
import type { LinkEvent } from "./link-event";
import { referenceRule, structureRule } from "./match";
import { ownerVerified, provenanceOf } from "./provenance";
import { type Lookup, type Reference, references } from "./resolve";
import { WORK_REQUEST, workRequestOf } from "./work-request";

const namesOf = (count: number): Names => {
  if (count === 0) {
    return "none";
  }
  return count === 1 ? "one" : "many";
};

const linkOf = (
  model: LinkModel,
  rule: Rule,
  from: string,
  to: string,
  evidence: readonly Evidence[]
): Found => ({
  ...canonical(model, { from, to, rel: rule.rel ?? "mentions" }),
  rule,
  tier: "extracted",
  evidence,
});

const joinEvidence = (model: LinkModel, { key, matcher, owner }: Joined) => [
  ...key.match.map((path) => ({
    eventId: matcher.id,
    path,
    provenance: provenanceOf(model, matcher, path, owner.subject),
  })),
  ...key.claim.map((path) => ({
    eventId: owner.id,
    path,
    provenance: provenanceOf(model, owner, path, owner.subject),
  })),
];

const referenceEvidence = (
  model: LinkModel,
  event: LinkEvent,
  ref: Reference
): Evidence => ({
  eventId: event.id,
  path: ref.path,
  span: ref.span,
  pattern: ref.pattern.name,
  provenance: provenanceOf(model, event, ref.path, ref.target),
  ...(ref.cue === undefined ? {} : { cue: ref.cue }),
});

const merged = <T extends { readonly evidence: readonly Evidence[] }>(
  rows: readonly T[],
  keyOf: (row: T) => string
): T[] =>
  [...Map.groupBy(rows, keyOf).values()].map((group) => ({
    ...(group[0] as T),
    evidence: group.flatMap((row) => row.evidence),
  }));

const ownerRecorded = (
  model: LinkModel,
  event: LinkEvent,
  links: readonly Found[]
) =>
  event.refs.some(
    (ref) =>
      bridgeTiers.has(ref.tier) && behaviourOf(model, ref.rel) !== "context"
  ) ||
  links.some(
    (link) =>
      link.from === event.id && behaviourOf(model, link.rel) !== "context"
  );

export const extract = (
  model: LinkModel,
  event: LinkEvent,
  lookup: Lookup,
  context: readonly LinkEvent[]
): Extraction => {
  const joined = joins(model, event, context);
  const structures = joined.joined.flatMap((join) => {
    const rule = structureRule(model, join.key.name, {
      from: roleOf(model, join.matcher.subject),
      to: roleOf(model, join.owner.subject),
    });
    return rule ? [{ rule, join, evidence: joinEvidence(model, join) }] : [];
  });
  const vouched = ({ rule, evidence }: (typeof structures)[number]) =>
    trusted(model, rule) &&
    evidence.every((item) => ownerVerified(item.provenance));
  const { resolved: refs, singleWork } = references(model, event, lookup);
  const names = namesOf(
    new Set(
      refs
        .filter((ref) => roleOf(model, ref.target)?.anchor)
        .map((ref) => ref.target)
    ).size
  );
  const from = roleOf(model, event.subject);
  const cited = refs.flatMap((ref) => {
    const requested = singleWork && workRequestOf(event, ref);
    const rule = referenceRule(
      model,
      {
        cue: requested ? WORK_REQUEST : ref.cue,
        names: requested ? "one" : names,
        pattern: ref.pattern.name,
      },
      { from, to: roleOf(model, ref.target) }
    );
    return rule
      ? [
          {
            rule,
            to: ref.target,
            evidence: [referenceEvidence(model, event, ref)],
          },
        ]
      : [];
  });
  const links = merged(
    [
      ...structures
        .filter(vouched)
        .map(({ rule, join, evidence }) =>
          linkOf(model, rule, join.matcher.id, join.owner.subject, evidence)
        ),
      ...cited
        .toSorted(
          (a, b) =>
            Number(b.rule.method === WORK_REQUEST) -
            Number(a.rule.method === WORK_REQUEST)
        )
        .filter(({ rule }) => rule.status === "context")
        .map(({ rule, to, evidence }) =>
          linkOf(model, rule, event.id, to, evidence)
        ),
    ],
    (link) => `${link.from}|${link.rel}|${link.to}`
  );
  const candidates = merged<Candidate>(
    [
      ...structures
        .filter(
          (structure) =>
            !vouched(structure) && structure.join.matcher.id === event.id
        )
        .map(({ rule, join, evidence }) => ({
          rule,
          to: join.owner.subject,
          evidence,
        })),
      ...cited,
    ],
    (candidate) => `${candidate.rule.method}|${candidate.to}`
  );
  return {
    links,
    candidates,
    names,
    ownerLinked: ownerRecorded(model, event, links),
    conflicts: joined.conflicts,
  };
};
