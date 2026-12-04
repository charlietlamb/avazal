import { Effect, Layer, Option } from "effect";
import { FakeJudgeLive } from "../../src/links/fake-judge";
import { defaultPolicy, LinkPolicy } from "../../src/links/policy";
import { fitOnDev } from "./fit";
import { hardWorld, runOn } from "./run-hard";

const arg = (name: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? undefined : process.argv[at + 1];
};

const items = Number(arg("items") ?? 400);
const split = (arg("split") ?? "test") as "dev" | "test" | "showcase";
const autoAccept = arg("auto-accept");
const freeText = (arg("free-text") ?? "mention") as "extract" | "mention";

const policy = Layer.succeed(LinkPolicy, {
  ...defaultPolicy,
  autoAcceptAbove: autoAccept ? Option.some(Number(autoAccept)) : Option.none(),
});

const program = Effect.gen(function* () {
  const world = hardWorld(items);
  const linker = {
    freeText,
    groupsPerCall: Number(arg("groups-per-call") ?? 1),
    ablate: {
      judge: process.argv.includes("--no-judge"),
      inference: process.argv.includes("--no-inference"),
    },
  };
  const fitted = process.argv.includes("--fit")
    ? yield* fitOnDev(world, { linker })
    : undefined;
  const { result, ms, score } = yield* runOn(world, {
    linker: { ...linker, ...fitted },
  });
  return {
    fitted,
    events: world.inputs.length,
    rows: result.rows.length,
    groups: result.groups,
    usage: result.usage,
    linkerMs: Math.round(ms),
    split,
    score: score(split),
  };
});

const report = await Effect.runPromise(
  program.pipe(Effect.provide(Layer.merge(policy, FakeJudgeLive)))
);
process.stdout.write(`${JSON.stringify(report, null, 1)}\n`);
