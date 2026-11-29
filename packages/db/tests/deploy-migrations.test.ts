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

const classOf = (tag: string) =>
  run(`classify_migration ${tag}`).stdout.split("\t")[1];

describe("deploy migration order", () => {
  test("every breaking migration is split or accepted in breaking.json", () => {
    const result = run("check_migrations");
    expect(result.stderr).toBe("");
    expect(result.code).toBe(0);
  });

  test("renames are breaking, drops run after the deploy, additions before", () => {
    expect(classOf("0107_agent_connections")).toBe("breaking");
    expect(classOf("0084_drop_labels")).toBe("contract");
    expect(classOf("0109_agent_devices")).toBe("expand");
  });

  test("drops wait for the new revision unless a later migration adds schema", () => {
    expect(run("before_update_count 108").stdout).toBe(
      run("migration_count").stdout
    );
    const blocked = run("before_update_count 82");
    expect(blocked.code).toBe(1);
    expect(blocked.stderr).toContain(
      "blocked: 0083_drop_deliverability is contract"
    );
  });
});
