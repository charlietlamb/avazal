import { expect, test } from "bun:test";
import { ConfigProvider, Effect, Layer } from "effect";
import { DevSandbox, DevSandboxLive } from "../../src/dev/dev-sandbox";

const sandboxFrom = (env: Record<string, string>) =>
  Effect.runPromise(
    DevSandbox.pipe(
      Effect.provide(
        DevSandboxLive.pipe(
          Layer.provide(
            Layer.setConfigProvider(
              ConfigProvider.fromMap(new Map(Object.entries(env)))
            )
          )
        )
      )
    )
  );

test("production never enables the sandbox even when requested", async () => {
  expect(
    await sandboxFrom({ NODE_ENV: "production", DEV_SANDBOX: "true" })
  ).toEqual({ enabled: false });
});

test("sandbox requires an explicit recognized environment even when off", async () => {
  const invalidEnvironments: Record<string, string>[] = [
    {},
    { NODE_ENV: "" },
    { NODE_ENV: "prod" },
  ];
  for (const env of invalidEnvironments) {
    await expect(sandboxFrom(env)).rejects.toThrow("NODE_ENV");
    await expect(sandboxFrom({ ...env, DEV_SANDBOX: "true" })).rejects.toThrow(
      "NODE_ENV"
    );
  }
});

test("local sandbox is opt-in for development and tests", async () => {
  for (const NODE_ENV of ["development", "test"]) {
    expect(await sandboxFrom({ NODE_ENV })).toEqual({ enabled: false });
    expect(await sandboxFrom({ NODE_ENV, DEV_SANDBOX: "true" })).toEqual({
      enabled: true,
    });
  }
});
