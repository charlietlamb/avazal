import { expect, test } from "bun:test";

const preload = new URL("../../scripts/dev-env.ts", import.meta.url).pathname;
const readEnvironment = (env: Record<string, string>) => {
  const result = Bun.spawnSync(
    [
      process.execPath,
      "--preload",
      preload,
      "-e",
      "console.log(JSON.stringify(Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(NODE_ENV|BETTER_AUTH_URL|AUTH_TRUSTED_ORIGINS|GMAIL_PUSH_)/.test(key)))))",
    ],
    { env }
  );
  return {
    ...result,
    values: result.exitCode === 0 ? JSON.parse(result.stdout.toString()) : {},
  };
};

test("dev launcher supplies local defaults without external configuration", () => {
  const result = readEnvironment({});
  expect(result.exitCode).toBe(0);
  expect(result.values).toEqual({
    NODE_ENV: "development",
    BETTER_AUTH_URL: "http://localhost:3005",
    AUTH_TRUSTED_ORIGINS: "http://localhost:3005,http://localhost:3007",
    GMAIL_PUSH_AUDIENCE: "http://127.0.0.1:3003/webhooks/gmail",
    GMAIL_PUSH_SERVICE_ACCOUNT: "gmail-push@avazal-dev.iam.gserviceaccount.com",
  });
});

test("dev launcher preserves configured values", () => {
  const env = {
    NODE_ENV: "test",
    BETTER_AUTH_URL: "http://localhost:4005",
    AUTH_TRUSTED_ORIGINS: "http://localhost:4005",
    GMAIL_PUSH_AUDIENCE: "http://localhost:4003/webhooks/gmail",
    GMAIL_PUSH_SERVICE_ACCOUNT: "push@custom.iam.gserviceaccount.com",
  };
  expect(readEnvironment(env).values).toEqual(env);
});

test("dev launcher does not fill production settings or hide an invalid environment", () => {
  expect(readEnvironment({ NODE_ENV: "production" }).values).toEqual({
    NODE_ENV: "production",
  });
  expect(readEnvironment({ NODE_ENV: "prod" }).exitCode).not.toBe(0);
});
