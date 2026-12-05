import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Schema } from "effect";
import { LinkDecision } from "./contract";
import { scoreArena } from "./score";
import { arenaTier } from "./tiers";

const Stored = Schema.Struct({
  rows: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      decisions: Schema.Array(LinkDecision),
      failure: Schema.optional(Schema.String),
    })
  ),
});
const RUN = /^(.+)-L1-dev-live-r\d+-/u;

const [dir] = process.argv.slice(2);
if (!dir) {
  throw new Error("usage: bun bench/linking/arena/rescore.ts <results dir>");
}
const arena = await arenaTier("L1", "dev");
const byId = new Map(arena.focals.map((focal) => [focal.id, focal]));
const scored = readdirSync(dir)
  .filter((file) => RUN.test(file))
  .sort()
  .map((file) => {
    const { rows } = Schema.decodeUnknownSync(Stored)(
      JSON.parse(readFileSync(join(dir, file), "utf8"))
    );
    const report = scoreArena(
      arena.world,
      arena.familyOf,
      rows.flatMap(({ id, decisions, failure }) => {
        const focal = byId.get(id);
        return focal
          ? [
              {
                focal,
                decisions,
                calls: [],
                failedCalls: 0,
                ms: 0,
                ...(failure === undefined ? {} : { failure }),
              },
            ]
          : [];
      })
    );
    const explicitWork = rows.some(({ decisions }) =>
      decisions.some(({ level }) => level === "work")
    );
    return {
      run: RUN.exec(file)?.[1] ?? file,
      failed: report.failed,
      exact: report.slices.all?.exact,
      work: explicitWork
        ? report.slices.all?.work
        : report.slices.all?.workFromExact,
    };
  });

const mean = (values: readonly (number | null | undefined)[]) => {
  const known = values.filter((value) => typeof value === "number");
  return known.length === 0
    ? "-"
    : Math.round((100 * known.reduce((a, b) => a + b, 0)) / known.length);
};
const [first] = scored;
process.stdout.write(
  `gold exact ${first?.exact?.gold ?? 0} work ${first?.work?.gold ?? 0}\n`
);
for (const [run, runs] of Map.groupBy(scored, (entry) => entry.run)) {
  const exact = runs.map((entry) => entry.exact);
  const work = runs.map((entry) => entry.work);
  process.stdout.write(
    `${run} runs ${runs.length} failed ${runs.reduce((sum, entry) => sum + entry.failed, 0)} exact ${mean(exact.map((e) => e?.precision))}/${mean(exact.map((e) => e?.recall))} work ${mean(work.map((w) => w?.precision))}/${mean(work.map((w) => w?.recall))}\n`
  );
}
