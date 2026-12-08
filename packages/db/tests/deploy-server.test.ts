import { describe, expect, test } from "bun:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(
  new URL("../../../infra/deploy-server.sh", import.meta.url)
);

const dockerfile = await Bun.file(
  fileURLToPath(new URL("../../../apps/server/Dockerfile", import.meta.url))
).text();
const imageCommand = (
  JSON.parse(
    dockerfile
      .split("\n")
      .findLast((line) => line.startsWith("CMD "))
      ?.slice(4) ?? "[]"
  ) as string[]
).join(" ");

const run = (body: string, input = "") => {
  const result = Bun.spawnSync(
    ["bash", "-c", `source "${script}" && ${body}`],
    { stdin: new TextEncoder().encode(input) }
  );
  return {
    code: result.exitCode,
    stdout: result.stdout.toString().trim(),
  };
};

const live = {
  ImageRepository: {
    ImageIdentifier: "repo/avazal-server:old",
    ImageConfiguration: {
      Port: "3003",
      StartCommand: "bun run apps/server/src/server.ts",
      RuntimeEnvironmentSecrets: { DATABASE_URL: "arn:old" },
      RuntimeEnvironmentVariables: { WORKER_ENABLED: "false" },
    },
  },
  CodeRepository: null,
};

const deployed = (start: string) =>
  JSON.parse(
    run(
      `with_image repo/avazal-server:new key '{}' '${start}' role server-identity`,
      JSON.stringify(live)
    ).stdout
  );

describe("deploy start command", () => {
  test("reads the start command from the revision's Dockerfile", () => {
    const head = run(`
      fixture=$(mktemp -d)
      trap 'rm -rf "$fixture"' EXIT
      while IFS= read -r name; do unset "$name"; done < <(git rev-parse --local-env-vars)
      DOCKERFILE=apps/server/Dockerfile
      mkdir -p "$fixture/apps/server"
      cp "$ROOT/$DOCKERFILE" "$fixture/$DOCKERFILE"
      ROOT=$fixture
      git -C "$ROOT" init -q
      git -C "$ROOT" add -f -- "$DOCKERFILE"
      git -C "$ROOT" -c core.hooksPath=/dev/null -c commit.gpgSign=false \\
        -c user.name=Fixture -c user.email=fixture@example.invalid commit -qm 'Dockerfile fixture'
      printf '\\nCMD ["fixture-dirty-command"]\\n' >> "$ROOT/$DOCKERFILE"
      start_command HEAD
      if start_command missing-fixture-revision > "$fixture/missing-command"; then exit 1; fi
      test ! -s "$fixture/missing-command"
    `);
    expect(head.code).toBe(0);
    expect(head.stdout).toBe(imageCommand);
    expect(head.stdout).not.toBe("fixture-dirty-command");
  });

  test("replaces the pinned start command so new images boot", () => {
    const source = deployed("bun --smol dist/server.js");
    expect(source.ImageRepository.ImageIdentifier).toBe(
      "repo/avazal-server:new"
    );
    expect(source.ImageRepository.ImageConfiguration).toEqual({
      Port: "3003",
      StartCommand: "bun --smol dist/server.js",
      RuntimeEnvironmentSecrets: {},
      RuntimeEnvironmentVariables: {
        INFISICAL_MACHINE_IDENTITY_ID: "server-identity",
        WORKER_ENABLED: "true",
        DATA_KMS_KEY_ID: "key",
        LEDGER_DATA_KMS_ROLE_ARN: "role",
      },
    });
    expect(source).not.toHaveProperty("CodeRepository");
  });

  test("keeps the service's start command when the Dockerfile has none", () => {
    expect(deployed("").ImageRepository.ImageConfiguration.StartCommand).toBe(
      "bun run apps/server/src/server.ts"
    );
  });
});

const provisioningFailure = [
  "[AppRunner] Successfully pulled your application image from ECR.",
  "[AppRunner] Provisioning instances and deploying image for publicly accessible service.",
  "[AppRunner] Failed to deploy your application image.",
].join("\n");
const healthFailure = [
  "[AppRunner] Provisioning instances and deploying image for publicly accessible service.",
  "[AppRunner] Performing health check on protocol `HTTP` [Path: '/healthz'], [Port: '3003'].",
  "[AppRunner] Failed to deploy your application image.",
].join("\n");

const stubbedRoll = (failures: number, provisioning: boolean) =>
  run(`
    PROVISION_RETRY_SECONDS=0
    attempts=0
    wait_until_idle() { :; }
    wait_for_instance_room() { :; }
    update_service() { echo "op"; }
    wait_for_operation() { attempts=$((attempts + 1)); [ "$attempts" -gt ${failures} ]; }
    provisioning_failed() { ${provisioning}; }
    log() { :; }
    roll_to arn repo/avazal-server:new && echo "ok $attempts" || echo "failed $attempts"
  `).stdout;

describe("deploy retries", () => {
  test("tells a provisioning failure from a failed health check", () => {
    expect(
      run(`failed_before_start "$(cat)" && echo yes`, provisioningFailure)
        .stdout
    ).toBe("yes");
    expect(
      run(`failed_before_start "$(cat)" || echo no`, healthFailure).stdout
    ).toBe("no");
  });

  test("retries an update App Runner could not provision", () => {
    expect(stubbedRoll(2, true)).toBe("ok 3");
    expect(stubbedRoll(9, true)).toBe("failed 6");
  });

  test("does not retry an image that failed its health check", () => {
    expect(stubbedRoll(1, false)).toBe("failed 1");
  });

  test("skips the rollback when App Runner already restored the previous image", () => {
    expect(
      run(`
        current_image() { echo repo/avazal-server:old; }
        roll_to() { echo rolled; }
        log() { echo "$*"; }
        roll_back arn repo/avazal-server:old key role
      `).stdout
    ).toBe("App Runner kept serving old; no rollback needed");
  });
});
