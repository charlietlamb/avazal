import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { LinkInput } from "../../../src/links/link-input";
import { identifierBearing } from "../paired-context";
import type { LinkDecision } from "./contract";
import { type EventVerdict, MEASURES, scoreEvent } from "./event-score";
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

type Rows = Map<string, readonly LinkDecision[]>;
const runs = new Map<string, Map<number, Rows>>();
for (const file of readdirSync(dir)) {
  const match = RUN.exec(file);
  if (!(match?.[1] && match[2])) {
    continue;
  }
  const { rows } = JSON.parse(readFileSync(join(dir, file), "utf8")) as {
    rows: { decisions: LinkDecision[]; id: string }[];
  };
  const byRepeat = runs.get(match[1]) ?? new Map<number, Rows>();
  byRepeat.set(
    Number(match[2]),
    new Map(rows.map(({ id, decisions }) => [id, decisions]))
  );
  runs.set(match[1], byRepeat);
}
const repeats = [
  ...new Set([...runs.values()].flatMap((byRepeat) => [...byRepeat.keys()])),
].sort();

const goldOf = (focal: LinkInput) =>
  world.truth.links.filter(({ fromSubject }) => fromSubject === focal.subject);

const slices: Record<string, (focal: LinkInput) => boolean> = {
  all: () => true,
  slackIdFree: (focal) =>
    focal.subject.startsWith("slack:") && !identifierBearing(focal),
  noGold: (focal) => goldOf(focal).length === 0,
};

type Policy = (focal: LinkInput, repeat: number) => readonly LinkDecision[];
const arm =
  (name: string): Policy =>
  (focal, repeat) =>
    runs.get(name)?.get(repeat)?.get(focal.id) ?? [];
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
