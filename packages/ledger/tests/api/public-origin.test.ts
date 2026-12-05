import { expect, test } from "bun:test";
import { ConfigProvider, Effect, Exit, Layer } from "effect";
import {
  PublicOrigin,
  PublicOriginLive,
} from "../../src/api/sources/public-origin";

const origin = (env: Record<string, string>) =>
  Effect.runPromiseExit(
    PublicOrigin.pipe(
      Effect.provide(
        PublicOriginLive.pipe(
          Layer.provide(
            Layer.setConfigProvider(
              ConfigProvider.fromMap(new Map(Object.entries(env)))
            )
          )
        )
      )
    )
  );

test("the public origin comes from API_ORIGIN, without a path", async () => {
  expect(await origin({ API_ORIGIN: "https://ledger.example.com/x" })).toEqual(
    Exit.succeed("https://ledger.example.com")
  );
});

test("a missing API_ORIGIN fails instead of yielding a relative URL", async () => {
  expect(Exit.isFailure(await origin({}))).toBe(true);
});
