import { ALLOWLIST, devRefusals, PACKAGE } from "./arena/dev-guard";

const refusals = devRefusals();
if (refusals.length > 0) {
  throw new Error(`dev-only tests refused:\n${refusals.join("\n")}`);
}
const { exitCode } = Bun.spawnSync(
  ["bun", "test", ...ALLOWLIST.map((file) => `./${file}`)],
  { cwd: PACKAGE, stdio: ["inherit", "inherit", "inherit"] }
);
process.exit(exitCode);
