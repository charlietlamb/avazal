import { expect, test } from "bun:test";
import { ConfigProvider, Effect } from "effect";
import { identityEvaluationProgram } from "./run";

const run = (values: Record<string, string>) =>
  Effect.runPromise(
    identityEvaluationProgram.pipe(
      Effect.withConfigProvider(
        ConfigProvider.fromMap(new Map(Object.entries(values)))
      )
    )
  );

test("requires a pinned linker rather than silently running the lab fallback", async () => {
  await expect(run({})).rejects.toThrow("requires the pinned real linker");
});

test("blocks standalone live evaluation without synthetic-data confirmation and an explicit cap", async () => {
  const settings = { LEDGER_IDENTITY_MODE: "jev" };
  await expect(run(settings)).rejects.toThrow("LEDGER_SCENARIO_SYNTHETIC_ONLY");
  await expect(
    run({ ...settings, LEDGER_SCENARIO_SYNTHETIC_ONLY: "yes" })
  ).rejects.toThrow("LEDGER_IDENTITY_MAX_CALLS");
});
