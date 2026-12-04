import { expect, test } from "bun:test";
import { fileURLToPath } from "node:url";

test("structure CLI repeats only the selected variant on L1 dev without spend", async () => {
  const replay = fileURLToPath(new URL("./replay.ts", import.meta.url));
  const child = Bun.spawn(
    [process.execPath, replay, "--variant", "hierarchy", "--repeat-count", "3"],
    { stdout: "pipe", stderr: "inherit" }
  );
  const { comparisons, mode, receipt, split, tier } = await new Response(
    child.stdout
  ).json();
  expect(await child.exited).toBe(0);
  expect({ mode, split, tier }).toEqual({
    mode: "dry",
    split: "dev",
    tier: "L1",
  });
  expect(comparisons).toMatchObject(
    [1, 2, 3].map((repeat) => ({
      approach: "structure-hierarchy",
      repeat,
      failures: [],
    }))
  );
  expect(receipt).toMatchObject({ freshCalls: 0, freshUsd: 0 });
});
