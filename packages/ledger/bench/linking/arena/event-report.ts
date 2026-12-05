import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { LinkInput } from "../../../src/links/link-input";
import { identifierBearing } from "../paired-context";
import type { LinkDecision } from "./contract";
import {
  type EventVerdict,
  goldOfWorld,
  healthyDecisions,
  MEASURES,
  type RunRow,
  scoreEvent,
} from "./event-score";
import { arenaTier } from "./tiers";

if (process.env.LEDGER_OPEN_CONFIRM) {
  throw new Error("event-report reads L1/dev only; unset LEDGER_OPEN_CONFIRM");
}

const dir = process.argv[2];
if (!dir) {
  throw new Error(
    "usage: bun bench/linking/arena/event-report.ts <stored-runs-dir>"
  );
}

const RUN = /^[\w-]+\.(.+)-L1-dev-live-r(\d+)-/u;
const ROUTE = { idBearing: "structure-full-exact", idFree: "listwise" };
const { world, focals } = await arenaTier("L1", "dev");
const focalIds = focals.map(({ id }) => id);

type Rows = ReturnType<typeof healthyDecisions>;
const runs = new Map<string, Map<number, Rows>>();
for (const file of readdirSync(dir)) {
  const match = RUN.exec(file);
  if (!(match?.[1] && match[2])) {
    continue;
  }
  const { rows } = JSON.parse(readFileSync(join(dir, file), "utf8")) as {
    rows: RunRow[];
  };
  const byRepeat = runs.get(match[1]) ?? new Map<number, Rows>();
  byRepeat.set(Number(match[2]), healthyDecisions(rows, focalIds));
  runs.set(match[1], byRepeat);
}
const repeats = [
  ...new Set([...runs.values()].flatMap((byRepeat) => [...byRepeat.keys()])),
].sort();

const gold = goldOfWorld(world.inputs, world.truth.links);
const goldOf = (focal: LinkInput) => gold.of(focal.subject);
const focalSubjects = new Set(focals.map(({ subject }) => subject));

const slices: Record<string, (focal: LinkInput) => boolean> = {
  all: () => true,
  slackIdFree: (focal) =>
    focal.subject.startsWith("slack:") && !identifierBearing(focal),
  noGold: (focal) => goldOf(focal).length === 0,
};

type Policy = (
  focal: LinkInput,
  repeat: number
) => readonly LinkDecision[] | undefined;
const arm =
  (name: string): Policy =>
  (focal, repeat) =>
    runs.get(name)?.get(repeat)?.get(focal.id);
const routed: Policy = (focal, repeat) =>
  arm(identifierBearing(focal) ? ROUTE.idBearing : ROUTE.idFree)(focal, repeat);

const verdict = (policy: Policy, focal: LinkInput, repeat: number) =>
  scoreEvent(goldOf(focal), policy(focal, repeat), world.truth.itemsOf);

const anyArm = (focal: LinkInput, repeat: number): EventVerdict => {
  const all = [...runs.keys()].map((name) => verdict(arm(name), focal, repeat));
  return Object.fromEntries(
    MEASURES.map((measure) => [measure, all.some((each) => each[measure])])
  ) as EventVerdict;
};

const counts = (judge: (focal: LinkInput, repeat: number) => EventVerdict) =>
  Object.fromEntries(
    MEASURES.map((measure) => [
      measure,
      Object.fromEntries(
        Object.entries(slices).map(([slice, inSlice]) => {
          const scoped = focals.filter(inSlice);
          const perRepeat = repeats.map(
            (repeat) =>
              scoped.filter((focal) => judge(focal, repeat)[measure]).length
          );
          const mean =
            perRepeat.reduce((sum, n) => sum + n, 0) / perRepeat.length;
          return [
            slice,
            {
              n: scoped.length,
              perRepeat,
              pct: Math.round((1000 * mean) / scoped.length) / 10,
            },
          ];
        })
      ),
    ])
  );

const report = {
  focals: focals.length,
  goldLinks: focals.reduce((sum, focal) => sum + goldOf(focal).length, 0),
  reattributed: {
    links: gold.moved.map(({ from, to, rel }) => `${from} -${rel}-> ${to}`),
    offFocals: gold.moved.filter(({ to }) => focalSubjects.has(to)).length,
    ontoFocals: gold.moved.filter(({ from }) => focalSubjects.has(from)).length,
  },
  unscoredRows: [...runs].flatMap(([name, byRepeat]) =>
    [...byRepeat]
      .filter(([, rows]) => rows.size < focals.length)
      .map(
        ([repeat, rows]) => `${name} r${repeat}: ${focals.length - rows.size}`
      )
  ),
  repeats,
  policies: {
    ...Object.fromEntries(
      [...runs.keys()]
        .sort()
        .map((name) => [name, counts((f, r) => verdict(arm(name), f, r))])
    ),
    [`route(${ROUTE.idBearing} | ${ROUTE.idFree})`]: counts((f, r) =>
      verdict(routed, f, r)
    ),
    "any-arm (hindsight, gold-aware)": counts(anyArm),
  },
};
process.stdout.write(`${JSON.stringify(report, null, 1)}\n`);
