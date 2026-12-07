import { expect, test } from "bun:test";
import { ConfigProvider, Effect, Logger, Option } from "effect";
import { ledgerLinearConfig } from "../src/auth/linear-provider";

const configured = (values: Record<string, string>) => {
  const logs: Record<string, unknown>[] = [];
  const config = ledgerLinearConfig.pipe(
    Effect.withConfigProvider(
      ConfigProvider.fromMap(new Map(Object.entries(values)))
    ),
    Effect.provide(
      Logger.replace(
        Logger.defaultLogger,
        Logger.make(({ message, annotations }) => {
          logs.push({
            message: [message].flat().join(" "),
            ...Object.fromEntries(annotations),
          });
        })
      )
    ),
    Effect.runSync
  );
  return { config, logs };
};

test("Linear stays off quietly when none of its keys are set", () => {
  const { config, logs } = configured({});
  expect(Option.isNone(config)).toBe(true);
  expect(logs).toEqual([]);
});

test("a partly configured Linear stays off and says which keys are missing", () => {
  const { config, logs } = configured({
    LEDGER_LINEAR_CLIENT_ID: "client",
  });
  expect(Option.isNone(config)).toBe(true);
  expect(logs).toEqual([
    expect.objectContaining({
      message: "Ledger Linear is off: its config is incomplete",
      error: expect.stringContaining("LEDGER_LINEAR_WEBHOOK_SECRET"),
    }),
  ]);
});

test("a complete Linear config turns Linear on", () => {
  const { config, logs } = configured({
    LEDGER_LINEAR_CLIENT_ID: "client",
    LEDGER_LINEAR_CLIENT_SECRET: "secret",
    LEDGER_LINEAR_WEBHOOK_SECRET: "webhook",
  });
  expect(Option.isSome(config)).toBe(true);
  expect(logs).toEqual([]);
});
