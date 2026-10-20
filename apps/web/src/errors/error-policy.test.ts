import { describe, expect, test } from "bun:test";
import type { AppError } from "@/errors/app-error";
import {
  entersReauth,
  handledInline,
  INLINE_ERRORS,
  isTimedOut,
  makeQueryToastLedger,
  shouldRetryQuery,
} from "@/errors/error-policy";

const network: AppError = { _tag: "Network", message: null, traceId: null };
const notFound: AppError = { _tag: "NotFound", message: null, traceId: null };
const signedOut: AppError = {
  _tag: "Unauthorized",
  message: null,
  traceId: null,
};

describe("makeQueryToastLedger", () => {
  test("toasts once per error state change", () => {
    const ledger = makeQueryToastLedger();
    const first = ledger.failed("inbox", network);
    const repeat = ledger.failed("inbox", network);
    const other = ledger.failed("thread", network);
    const changed = ledger.failed("inbox", signedOut);
    ledger.succeeded("inbox");
    const again = ledger.failed("inbox", signedOut);
    expect([first, repeat, other, changed, again]).toEqual([
      true,
      false,
      true,
      true,
      true,
    ]);
  });
});

describe("handledInline", () => {
  test("skips every error for inline mutations", () => {
    expect(handledInline(INLINE_ERRORS, network)).toBe(true);
  });

  test("skips only the listed tags", () => {
    const meta = { inlineErrors: ["NotFound"] } as const;
    expect([
      handledInline(meta, notFound),
      handledInline(meta, network),
      handledInline(undefined, network),
    ]).toEqual([true, false, false]);
  });
});

describe("shouldRetryQuery", () => {
  test("retries transient failures a few times", () => {
    expect([
      shouldRetryQuery(0, network),
      shouldRetryQuery(3, network),
      shouldRetryQuery(0, signedOut),
      shouldRetryQuery(0, notFound),
    ]).toEqual([true, false, false, false]);
  });

  test("knows a read that timed out", () => {
    expect([
      isTimedOut(new DOMException("signal timed out", "TimeoutError")),
      isTimedOut(new TypeError("Failed to fetch")),
    ]).toEqual([true, false]);
  });
});

describe("entersReauth", () => {
  test("fires only on the transition into reconnect", () => {
    expect([
      entersReauth(false, true),
      entersReauth(true, true),
      entersReauth(true, false),
    ]).toEqual([true, false, false]);
  });
});
