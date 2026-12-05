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
    "the ledger deploy gate refuses only the documented maintenance migration",
    () => {
      const ledger = `MIGRATIONS_DIR="$(cd "$(dirname "${script}")/../packages/ledger/drizzle-ledger" && pwd)" && JOURNAL="$MIGRATIONS_DIR/meta/_journal.json" && BREAKING_ACCEPTED="$MIGRATIONS_DIR/breaking.json"`;
      const result = run(`${ledger} && non_additive_migrations 0`);
      expect(result.stderr).toBe("");
      expect(
        result.stdout.split("\n").map((line) => line.split("\t")[0])
      ).toEqual(["0012_source_scoped_erasure"]);
      expect(result.code).toBe(0);
      expect(run(`${ledger} && non_additive_migrations 12`).stdout).toBe(
        result.stdout
      );
      expect(run(`${ledger} && non_additive_migrations 13`)).toEqual({
        code: 0,
        stdout: "",
        stderr: "",
      });
    },
    SHELL_TIMEOUT
  );

  test(
    "the server deploy refuses destructive ledger migrations and rolls back",
    () => {
      const result = Bun.spawnSync([
        "bash",
        fileURLToPath(
          new URL("../../../infra/deploy-server.test.sh", import.meta.url)
        ),
      ]);
      expect(result.stderr.toString()).toBe("");
      expect(result.exitCode).toBe(0);
    },
    SHELL_TIMEOUT
  );
});
