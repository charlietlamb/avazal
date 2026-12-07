import { readdir, readFile } from "node:fs/promises";
import { ASKS_THRESHOLD } from "@avazal/asks/ask-questions";
import {
  type InboxTuning,
  type NotePicks,
  type Rating,
  type Sensitivity,
  shows,
} from "../../src/inbox/sensitivity";
import {
  CASES,
  type Case,
  eventOf,
  PREFERENCES,
  type Preference,
  STOPS,
  wanted,
} from "./cases";

interface Result extends Rating {
  readonly asksAction: number;
  readonly id: string;
}

const dir = new URL("./results/", import.meta.url);
const latest = (await readdir(dir)).sort().at(-1) ?? "";
const { model, picks, results } = JSON.parse(
  await readFile(new URL(latest, dir), "utf8")
) as {
  model: string;
  picks: Record<string, Partial<NotePicks>>;
  results: Result[];
};
const byId = new Map(results.map((result) => [result.id, result]));
const resultOf = (found: Case) => byId.get(found.id) as Result;

const today = (found: Case) =>
  found.cue === "review" || resultOf(found).asksAction >= ASKS_THRESHOLD;

const tuned = (tuning: InboxTuning) => (found: Case) =>
  today(found) && shows(tuning, eventOf(found).type, resultOf(found));

const pct = (part: number, whole: number) =>
  whole === 0
    ? "n/a"
    : `${((100 * part) / whole).toFixed(0)}% (${part}/${whole})`;

const row = (
  label: string,
  show: (found: Case) => boolean,
  preference: Preference,
  stop: Sensitivity
) => {
  const hits = CASES.filter(show);
  const want = (found: Case) => wanted(found, preference, stop);
  const right = hits.filter(want);
  const truth = CASES.filter(want);
  const ids = (list: readonly Case[]) => list.map(({ id }) => id).join(" ");
  return `| ${label} | ${preference} | ${stop} | ${hits.length} | ${pct(right.length, hits.length)} | ${pct(right.length, truth.length)} | ${ids(hits.filter((found) => !want(found)))} | ${ids(truth.filter((found) => !show(found)))} |`;
};

const preferences: Preference[] = [
  "none",
  ...(Object.keys(PREFERENCES) as Preference[]),
];
const lines = [
  `model ${model}, ${CASES.length} cases, results/${latest}`,
  `picks ${JSON.stringify(picks)}`,
  "",
  "| Judge | Instruction | Stop | Shown | Precision | Recall | Noise shown | Missed |",
  "|---|---|---|---|---|---|---|---|",
  ...STOPS.map((stop) => row("today", today, "none", stop)),
  ...preferences.flatMap((preference) =>
    STOPS.map((sensitivity) =>
      row(
        "tuned",
        tuned({ sensitivity, picks: picks[preference] ?? {} }),
        preference,
        sensitivity
      )
    )
  ),
];
process.stdout.write(`${lines.join("\n")}\n`);
