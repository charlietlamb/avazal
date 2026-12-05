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
      `with_image repo/avazal-server:new key '{"SLACK_TOKEN":"arn:new"}' '${start}' role`,
      JSON.stringify(live)
    ).stdout
  );

describe("deploy start command", () => {
  test("reads the start command from the revision's Dockerfile", () => {
    const head = run("start_command HEAD");
    expect(head.code).toBe(0);
    expect(head.stdout).toBe(imageCommand);
    expect(run("start_command 0000000").stdout).toBe("");
  });

  test("replaces the pinned start command so new images boot", () => {
    const source = deployed("bun --smol dist/server.js");
    expect(source.ImageRepository.ImageIdentifier).toBe(
      "repo/avazal-server:new"
    );
    expect(source.ImageRepository.ImageConfiguration).toEqual({
      Port: "3003",
      StartCommand: "bun --smol dist/server.js",
      RuntimeEnvironmentSecrets: {
        DATABASE_URL: "arn:old",
        SLACK_TOKEN: "arn:new",
      },
      RuntimeEnvironmentVariables: {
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
