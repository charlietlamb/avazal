import { describe, expect, test } from "bun:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(
  new URL("../../../infra/migrations.sh", import.meta.url)
);

const run = (body: string) => {
  const result = Bun.spawnSync(["bash", "-c", `source "${script}" && ${body}`]);
  return {
    code: result.exitCode,
    stdout: result.stdout.toString().trim(),
    stderr: result.stderr.toString(),
  };
};

const SHELL_TIMEOUT = 30_000;

const classOf = (tag: string) =>
  run(`classify_migration ${tag}`).stdout.split("\t")[1];

describe("deploy migration order", () => {
  test(
    "every breaking migration is split or accepted in breaking.json",
    () => {
      const result = run("check_migrations");
      expect(result.stderr).toBe("");
      expect(result.code).toBe(0);
    },
    SHELL_TIMEOUT
  );

  test(
    "renames are breaking, drops run after the deploy, additions before",
    () => {
      expect(classOf("0107_agent_connections")).toBe("breaking");
      expect(classOf("0084_drop_labels")).toBe("contract");
      expect(classOf("0109_agent_devices")).toBe("expand");
    },
    SHELL_TIMEOUT
  );

  test(
    "drops wait for the new revision unless a later migration adds schema",
    () => {
      const through110 = `journal=$(mktemp) && jq '.entries |= .[:110]' "$JOURNAL" > "$journal" && JOURNAL="$journal"`;
      expect(run(`${through110} && before_update_count 108`).stdout).toBe(
        "110"
      );
      expect(run(`${through110} && before_update_count 110`).stdout).toBe(
        "110"
      );
      const blocked = run(`${through110} && before_update_count 82`);
      expect(blocked.code).toBe(1);
      expect(blocked.stderr).toContain(
        "blocked: 0083_drop_deliverability is contract"
      );
    },
    SHELL_TIMEOUT
  );

  test(
    "every ledger migration is additive or accepted in breaking.json",
    () => {
      const ledger = `MIGRATIONS_DIR="$(cd "$(dirname "${script}")/../packages/ledger/drizzle-ledger" && pwd)" && JOURNAL="$MIGRATIONS_DIR/meta/_journal.json" && BREAKING_ACCEPTED="$MIGRATIONS_DIR/breaking.json"`;
      const result = run(
        `${ledger} && unaccepted_migrations 0 breaking mixed contract`
      );
      expect(result.stderr).toBe("");
      expect(result.stdout).toBe("");
      expect(result.code).toBe(0);
    },
    SHELL_TIMEOUT
  );

  test(
    "a ledger deploy refuses destructive migrations and rolls back the whole service",
    () => {
      const result = Bun.spawnSync([
        "bash",
        fileURLToPath(
          new URL("../../../infra/ledger/deploy.test.sh", import.meta.url)
        ),
      ]);
      expect(result.stderr.toString()).toBe("");
      expect(result.exitCode).toBe(0);
    },
    SHELL_TIMEOUT
  );
});
