import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const bin = mkdtempSync(join(tmpdir(), "infisical-run-"));
const calls = join(bin, "calls");

writeFileSync(
  join(bin, "infisical"),
  `#!/bin/sh
echo "$*" >>"$CALLS"
case "$1" in
  login) [ "$LOGIN_FAILS" != 1 ] && echo machine-token ;;
  run)
    echo "token $INFISICAL_TOKEN" >>"$CALLS"
    while [ "$1" != -- ]; do shift; done
    shift
    exec env WORKER_ENABLED=infisical PORT=9999 CONTEXT_API_KEY=context LEDGER_CURSOR_KEY=cursor \\
      AWS_ACCESS_KEY_ID=operator AWS_SECRET_ACCESS_KEY=operator AWS_ENDPOINT_URL_KMS=http://localstack \\
      LEDGER_MIGRATOR_DATABASE_URL=migrator "$@"
    ;;
esac
`,
  { mode: 0o755 }
);

afterAll(() => rmSync(bin, { recursive: true, force: true }));

const start = (env: Record<string, string>) => {
  rmSync(calls, { force: true });
  const result = Bun.spawnSync(
    ["sh", join(root, "apps/server/infisical-run.sh"), "printenv"],
    {
      cwd: root,
      env: {
        PATH: `${bin}:${process.env.PATH}`,
        CALLS: calls,
        WORKER_ENABLED: "false",
        PORT: "3003",
        ...env,
      },
    }
  );
  return {
    code: result.exitCode,
    stdout: result.stdout.toString(),
    stderr: result.stderr.toString(),
    calls: readFileSync(calls, { flag: "a+" }).toString(),
  };
};

describe("server start through Infisical", () => {
  test("logs in with the instance role and runs the server with prod secrets", () => {
    const run = start({ INFISICAL_MACHINE_IDENTITY_ID: "server-identity" });
    expect(run.code).toBe(0);
    expect(run.calls).toContain(
      "login --method=aws-iam --machine-identity-id=server-identity --plain --silent"
    );
    expect(run.calls).toContain(
      "run --projectId=eaab2efa-7aef-4fc7-aa48-5ff82a62c410 --env=prod --recursive --silent --"
    );
    expect(run.calls).toContain("token machine-token");
    const env = run.stdout.split("\n");
    expect(env).toContain("CONTEXT_API_KEY=context");
    expect(env).toContain("LEDGER_CURSOR_KEY=cursor");
  });

  test("keeps the deploy's variables and drops operator credentials", () => {
    const env = start({
      INFISICAL_MACHINE_IDENTITY_ID: "server-identity",
    }).stdout.split("\n");
    expect(env).toContain("WORKER_ENABLED=false");
    expect(env).toContain("PORT=3003");
    for (const name of [
      "AWS_ACCESS_KEY_ID",
      "AWS_SECRET_ACCESS_KEY",
      "AWS_ENDPOINT_URL_KMS",
      "LEDGER_MIGRATOR_DATABASE_URL",
      "INFISICAL_TOKEN",
    ]) {
      expect(env.some((line) => line.startsWith(`${name}=`))).toBe(false);
    }
  });

  test("refuses to start without an identity or a login", () => {
    const missing = start({});
    expect(missing.code).not.toBe(0);
    expect(missing.stderr).toContain(
      "INFISICAL_MACHINE_IDENTITY_ID is not set"
    );
    const failed = start({
      INFISICAL_MACHINE_IDENTITY_ID: "server-identity",
      LOGIN_FAILS: "1",
    });
    expect(failed.code).not.toBe(0);
    expect(failed.stderr).toContain("AWS IAM login failed");
    expect(failed.calls).not.toContain("run ");
  });
});
