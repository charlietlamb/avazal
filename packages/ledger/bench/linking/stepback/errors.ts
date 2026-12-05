import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { asOfView } from "../arena/as-of-view";
import type { LinkDecision } from "../arena/contract";
import { ARENA_RESULTS } from "../arena/jev";
import { arenaTier } from "../arena/tiers";
import { identifierBearing } from "../paired-context";

const [arm = "baseline", repeat = "1", out = "/tmp/stepback-errors.json"] =
  process.argv.slice(2);
const DIR = join(ARENA_RESULTS, "stepback");
const file = readdirSync(DIR).find((name) =>
  name.startsWith(`stepback.${arm}-L1-dev-live-r${repeat}-`)
);
if (!file) {
  throw new Error(`no live result for ${arm} r${repeat}`);
}
const stored = JSON.parse(readFileSync(join(DIR, file), "utf8")) as {
  rows: { id: string; decisions: LinkDecision[]; failure?: string }[];
};

const { world, focals, familyOf } = await arenaTier("L1", "dev");
const { itemsOf, links } = world.truth;
const byId = new Map(focals.map((focal) => [focal.id, focal]));
const bySubject = new Map(world.inputs.map((input) => [input.subject, input]));
const titleOf = (subject: string) => bySubject.get(subject)?.title ?? "?";
const bodyOf = (subject: string) =>
  (bySubject.get(subject)?.text ?? "").slice(0, 600);
const items = (subject: string) => [...itemsOf(subject)];

const cases = stored.rows.flatMap((row) => {
  const focal = byId.get(row.id);
  if (!focal) {
    return [];
  }
  const gold = links.filter(({ fromSubject }) => fromSubject === focal.subject);
  const goldKeys = new Set(gold.map(({ to, rel }) => `${to}\n${rel}`));
  const goldItems = new Set(gold.map(({ workItem }) => workItem));
  const focalItems = new Set(items(focal.subject));
  const visible = new Set(
    asOfView(world.inputs, world.set.people, focal).events.map(
      ({ subject }) => subject
    )
  );
  const exact = row.decisions.filter(({ level }) => level === "exact");
  const live = exact.filter(({ abstain }) => !abstain);
  const candidate = (target: string) =>
    exact.find((decision) => decision.target === target);
  const misses = gold
    .filter(
      ({ to, rel }) =>
        !live.some(
          (decision) => decision.target === to && decision.relation === rel
        )
    )
    .map(({ to, rel, workItem }) => {
      const found = candidate(to);
      return {
        to,
        rel,
        workItem,
        title: titleOf(to),
        retrieved: found !== undefined,
        visible: visible.has(to),
        emittedRelation: found?.relation,
        candidate: found && {
          confidence: found.confidence,
          abstain: found.abstain ?? false,
          evidence: found.evidence,
        },
      };
    });
  const falsePositives = live
    .filter(({ target, relation }) => !goldKeys.has(`${target}\n${relation}`))
    .map(({ target, relation, confidence, evidence }) => ({
      target,
      relation,
      confidence,
      evidence,
      title: titleOf(target),
      body: bodyOf(target),
      sameWorkItem: items(target).some((item) => goldItems.has(item)),
      focalSameItem: items(target).some((item) => focalItems.has(item)),
      targetIsGoldWithOtherRelation: gold.some(({ to }) => to === target),
    }));
  if (misses.length === 0 && falsePositives.length === 0) {
    return [];
  }
  return [
    {
      focal: focal.subject,
      id: focal.id,
      family: familyOf(focal),
      idBearing: identifierBearing(focal),
      type: focal.type,
      occurredAt: focal.occurredAt,
      title: focal.title,
      body: (focal.text ?? "").slice(0, 1200),
      refs: focal.refs,
      gold: gold.map(({ to, rel, workItem }) => ({
        to,
        rel,
        workItem,
        title: titleOf(to),
        body: bodyOf(to),
      })),
      misses,
      falsePositives,
      candidates: exact
        .toSorted((a, b) => b.confidence - a.confidence)
        .map(({ target, relation, confidence, abstain, evidence }) => ({
          target,
          relation,
          confidence: Number(confidence.toFixed(3)),
          live: !abstain,
          gold: goldKeys.has(`${target}\n${relation}`),
          goldItem: items(target).some((item) => goldItems.has(item)),
          title: titleOf(target),
          evidence: evidence.join(" "),
        })),
    },
  ];
});

writeFileSync(out, JSON.stringify(cases, null, 1));
process.stdout.write(
  `${cases.length} focals with errors; misses ${cases.reduce((n, c) => n + c.misses.length, 0)} (not retrieved ${cases.reduce((n, c) => n + c.misses.filter((m) => !m.retrieved).length, 0)}, wrong relation ${cases.reduce((n, c) => n + c.misses.filter((m) => m.emittedRelation && m.emittedRelation !== m.rel).length, 0)}); false positives ${cases.reduce((n, c) => n + c.falsePositives.length, 0)} (same work item ${cases.reduce((n, c) => n + c.falsePositives.filter((f) => f.sameWorkItem).length, 0)}, gold target wrong relation ${cases.reduce((n, c) => n + c.falsePositives.filter((f) => f.targetIsGoldWithOtherRelation).length, 0)})\n`
);
