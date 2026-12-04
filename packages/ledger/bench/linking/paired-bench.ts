import { Effect } from "effect";
import { LocalEmbedderLive } from "./local-embedder";
import { pairedCandidates } from "./paired-context";
import { comparisonArms } from "./paired-judge";
import { fitArm, summarizeArm } from "./paired-results";
import { runArm, runCue } from "./paired-run";
import { fitComparison, pairedSession } from "./paired-session";
import { pairedSuite, pairedWorld } from "./paired-suite";

const mode = process.argv[2];
const split = process.argv[3];
if (
  !(
    (mode === "cue" && (split === "dev" || split === "test")) ||
    ((mode === "dev" || mode === "gate") && split === undefined)
  )
) {
  throw new Error("Usage: paired-bench.ts cue <dev|test> | dev | gate");
}

const { world, messages } =
  mode === "gate"
    ? pairedWorld(
        "holdout",
        (
          await import("./corpora/synthetic/holdout-scenarios")
        ).makeHoldoutScenarioCorpus()
      )
    : pairedSuite(split === "test" ? "test" : "dev");
const candidates = pairedCandidates(world, messages).pipe(
  Effect.provide(LocalEmbedderLive())
);

if (mode === "cue") {
  const groups = await Effect.runPromise(candidates);
  process.stdout.write(
    `${JSON.stringify(summarizeArm(runCue(groups), world, [], undefined), null, 2)}\n`
  );
} else {
  const result = await pairedSession(mode, (frozen) =>
    Effect.gen(function* () {
      const groups = yield* candidates;
      const runs = yield* Effect.forEach(comparisonArms, (arm) =>
        runArm(groups, arm, world.inputs).pipe(
          Effect.map((run) => [arm, run] as const)
        )
      );
      const arms =
        frozen?.arms ??
        fitComparison(
          runs.map(([arm, { observations }]) => [
            arm,
            fitArm(observations, world),
          ])
        );
      const calls = runs.flatMap(([, run]) => run.calls);
      return {
        arms,
        failedCalls: calls.filter(({ failure }) => failure !== undefined)
          .length,
        freshCalls: calls.filter(
          ({ cached, failure }) => !cached && failure === undefined
        ).length,
        result: {
          cue: summarizeArm(runCue(groups), world, [], undefined),
          ...Object.fromEntries(
            runs.map(([arm, { observations, calls }]) => [
              arm,
              summarizeArm(observations, world, calls, arms[arm]),
            ])
          ),
        },
      };
    })
  );
  process.stdout.write(`${result}\n`);
}
