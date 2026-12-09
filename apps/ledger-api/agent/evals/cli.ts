import { join } from "node:path";
import { parseArgs } from "node:util";
import { PUSH_CASES } from "./push-cases";
import { runPush, scorePush } from "./push-run";
import { answer, runReplies } from "./reply-run";
import { renderReport } from "./report";
import { TRIGGER_CASES } from "./trigger-cases";
import { runTriggers } from "./trigger-run";
import type { Arm, Kind, Sections } from "./types";

const REPORTS = join(import.meta.dir, "reports");
const DEFAULT_INSTRUCTIONS = join(import.meta.dir, "..", "instructions.md");

const { values } = parseArgs({
  options: {
    arm: { type: "string" },
    only: { type: "string" },
    instructions: { type: "string", default: DEFAULT_INSTRUCTIONS },
    tag: { type: "string", default: new Date().toISOString().slice(0, 10) },
  },
});

const isArm = (value: string | undefined): value is Arm =>
  value === "before" || value === "after";

const isKind = (value: string | undefined): value is Kind | undefined =>
  value === undefined ||
  value === "replies" ||
  value === "pushes" ||
  value === "triggers";

if (!(isArm(values.arm) && isKind(values.only))) {
  throw new Error(
    "usage: --arm before|after [--only replies|pushes|triggers] [--instructions path] [--tag name]"
  );
}

const { arm, only } = { arm: values.arm, only: values.only };
const tag = values.tag ?? "";
const dataPath = (name: Arm) => join(REPORTS, `${tag}-${name}.json`);
const runs = (kind: Kind) => only === undefined || only === kind;

const load = async (name: Arm): Promise<Sections> => {
  const file = Bun.file(dataPath(name));
  return (await file.exists()) ? await file.json() : {};
};

const instructions = await Bun.file(values.instructions).text();

const write = (id: string, question: string) =>
  answer({ id, question, calls: [], requiredLinks: [] }, instructions);

const previous = await load(arm);
const own: Sections = {
  ...previous,
  ...(runs("replies") ? { replies: await runReplies(instructions) } : {}),
  ...(runs("pushes")
    ? {
        pushes: await Promise.all(
          PUSH_CASES.map(async (pushCase) =>
            scorePush(pushCase, await runPush(arm, pushCase, write))
          )
        ),
      }
    : {}),
  ...(runs("triggers")
    ? { triggers: await runTriggers(TRIGGER_CASES, instructions) }
    : {}),
};

const report = renderReport(
  arm,
  tag,
  own,
  await load(arm === "before" ? "after" : "before")
);
await Bun.write(dataPath(arm), JSON.stringify(own, null, 2));
await Bun.write(join(REPORTS, `${tag}-${arm}.md`), report);
console.log(report);
