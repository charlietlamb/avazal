import { spawnSync } from "node:child_process";

const [corpus = "synthetic", judge = "jev", ...variants] =
  process.argv.slice(2);

for (const variant of variants) {
  const run = spawnSync(
    "bun",
    [
      "bench/linking/accuracy.ts",
      "--corpus",
      corpus,
      "--variant",
      variant,
      "--judge",
      judge,
      "--max-usd",
      "3",
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }
  );
  process.stdout.write(`=== ${corpus} ${variant} ${judge}\n${run.stdout}\n`);
}
