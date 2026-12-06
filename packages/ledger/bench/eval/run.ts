import { mkdir, writeFile } from "node:fs/promises";
import { Config, DateTime, Effect, Option } from "effect";
import { type ConfigReport, type EvalConfig, evaluate } from "./evaluate";
import { summary } from "./report";

const CONFIGS: Readonly<Record<string, EvalConfig>> = {
  nojudge: { name: "nojudge", judge: "none", people: "linked" },
  oracle: { name: "oracle", judge: "oracle", people: "linked" },
  "oracle-unlinked": {
    name: "oracle-unlinked",
    judge: "oracle",
    people: "unlinked",
  },
  jev: { name: "jev", judge: "jev", people: "linked" },
};

const chosen = Effect.gen(function* () {
  const names = (yield* Config.string("LEDGER_EVAL_CONFIGS").pipe(
    Config.withDefault("nojudge,oracle,jev")
  ))
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
  const configs = names.map((name) => {
    const found = CONFIGS[name];
    if (!found) {
      throw new Error(
        `unknown config ${name}; use ${Object.keys(CONFIGS).join(", ")}`
      );
    }
    return found;
  });
  const key = yield* Config.option(Config.string("TYPESAFE_API_KEY"));
  if (configs.some(({ judge }) => judge === "jev") && Option.isNone(key)) {
    return yield* Effect.dieMessage("jev config needs TYPESAFE_API_KEY");
  }
  return configs;
});

const RESULTS = new URL("./results/", import.meta.url);

const main = Effect.gen(function* () {
  const stamp = DateTime.formatIso(yield* DateTime.now).replaceAll(":", "-");
  const configs = yield* chosen;
  const reports: ConfigReport[] = [];
  for (const config of configs) {
    yield* Effect.logInfo("linking eval config", config.name);
    reports.push(yield* evaluate(config));
  }
  const dir = new URL(`./${stamp}/`, RESULTS);
  const markdown = summary(stamp, reports);
  yield* Effect.promise(async () => {
    await mkdir(dir, { recursive: true });
    await writeFile(
      new URL("report.json", dir),
      JSON.stringify({ stamp, reports }, null, 2)
    );
    await writeFile(new URL("summary.md", dir), markdown);
  });
  yield* Effect.logInfo("linking eval written", dir.pathname);
  yield* Effect.sync(() => process.stdout.write(`${markdown}\n`));
});

Effect.runPromise(main).catch((error: unknown) => {
  process.stderr.write(`${String(error)}\n`);
  process.exit(1);
});
