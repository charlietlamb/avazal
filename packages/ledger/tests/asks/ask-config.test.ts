import { describe, expect, test } from "bun:test";
import { ConfigProvider, Effect } from "effect";
import { AskConfig } from "../../src/asks/ask-config";

const judgeWith = (env: ReadonlyArray<readonly [string, string]>) =>
  Effect.runSync(
    AskConfig.pipe(
      Effect.map(({ judge }) => judge),
      Effect.withConfigProvider(ConfigProvider.fromMap(new Map(env)))
    )
  );

describe("ask config", () => {
  test("the judge runs whenever the Jev key is present", () => {
    expect(judgeWith([["TYPESAFE_API_KEY", "key"]])).toBe(true);
  });

  test("the judge is off without the Jev key", () => {
    expect(judgeWith([])).toBe(false);
  });
});
