import { describe, expect, test } from "bun:test";
import type { MailAccountStatus } from "@avazal/schema/mail/events";
import {
  type AccountSignal,
  GMAIL_SCOPE_MISSING,
  isActive,
  type SignalFor,
  transition,
} from "../src/domain/account";

const allSignals: readonly AccountSignal[] = [
  { _tag: "BackfillStarted" },
  { _tag: "BackfillCompleted" },
  { _tag: "SyncFailed", reason: "quota" },
  { _tag: "SyncRecovered" },
  { _tag: "AuthRevoked" },
  { _tag: "Reconnected" },
  { _tag: "Disconnect" },
];

const outcomes = (from: MailAccountStatus) =>
  Object.fromEntries(
    allSignals.map((signal) => [
      signal._tag,
      transition(from, signal as SignalFor<MailAccountStatus>)?._tag ?? null,
    ])
  );

describe("transition", () => {
  test("Connecting starts backfill, loses auth, or disconnects", () => {
    expect(outcomes({ _tag: "Connecting" })).toEqual({
      BackfillStarted: "Backfilling",
      BackfillCompleted: null,
      SyncFailed: null,
      SyncRecovered: null,
      AuthRevoked: "ReauthRequired",
      Reconnected: null,
      Disconnect: "Disconnected",
    });
  });

  test("Backfilling completes into Live or degrades", () => {
    expect(outcomes({ _tag: "Backfilling" })).toEqual({
      BackfillStarted: null,
      BackfillCompleted: "Live",
      SyncFailed: "Degraded",
      SyncRecovered: null,
      AuthRevoked: "ReauthRequired",
      Reconnected: null,
      Disconnect: "Disconnected",
    });
  });

  test("Live degrades, loses auth, or disconnects", () => {
    const liveRejectsReconnect: [
      Extract<SignalFor<{ _tag: "Live" }>, { _tag: "Reconnected" }>,
    ] extends [never]
      ? true
      : false = true;

    expect(liveRejectsReconnect).toBe(true);
    expect(outcomes({ _tag: "Live" })).toEqual({
      BackfillStarted: null,
      BackfillCompleted: null,
      SyncFailed: "Degraded",
      SyncRecovered: null,
      AuthRevoked: "ReauthRequired",
      Reconnected: null,
      Disconnect: "Disconnected",
    });
  });

  test("Degraded recovers into Live and keeps the latest reason", () => {
    expect(outcomes({ _tag: "Degraded", reason: "old" })).toEqual({
      BackfillStarted: null,
      BackfillCompleted: "Live",
      SyncFailed: "Degraded",
      SyncRecovered: "Live",
      AuthRevoked: "ReauthRequired",
      Reconnected: null,
      Disconnect: "Disconnected",
    });
    expect(
      transition(
        { _tag: "Degraded", reason: "old" },
        { _tag: "SyncFailed", reason: "new" }
      )
    ).toEqual({ _tag: "Degraded", reason: "new" });
  });

  test("ReauthRequired reconnects into Connecting", () => {
    expect(outcomes({ _tag: "ReauthRequired" })).toEqual({
      BackfillStarted: null,
      BackfillCompleted: null,
      SyncFailed: null,
      SyncRecovered: null,
      AuthRevoked: null,
      Reconnected: "Connecting",
      Disconnect: "Disconnected",
    });
  });

  test("ReauthRequired can record missing Gmail consent without reconnecting", () => {
    expect(
      transition(
        { _tag: "ReauthRequired" },
        { _tag: "AuthRevoked", reason: GMAIL_SCOPE_MISSING }
      )
    ).toEqual({ _tag: "ReauthRequired" });
  });

  test("Disconnected accepts no signal", () => {
    const disconnectedTakesNoSignal: [
      SignalFor<{ _tag: "Disconnected" }>,
    ] extends [never]
      ? true
      : false = true;

    expect(disconnectedTakesNoSignal).toBe(true);
    expect(outcomes({ _tag: "Disconnected" })).toEqual({
      BackfillStarted: null,
      BackfillCompleted: null,
      SyncFailed: null,
      SyncRecovered: null,
      AuthRevoked: null,
      Reconnected: null,
      Disconnect: null,
    });
  });
});

describe("isActive", () => {
  test("only reauth-required and disconnected mailboxes are inactive", () => {
    const statuses: readonly MailAccountStatus[] = [
      { _tag: "Connecting" },
      { _tag: "Backfilling" },
      { _tag: "Live" },
      { _tag: "Degraded", reason: "quota" },
      { _tag: "ReauthRequired" },
      { _tag: "Disconnected" },
    ];
    expect(
      statuses.filter((status) => !isActive(status)).map(({ _tag }) => _tag)
    ).toEqual(["ReauthRequired", "Disconnected"]);
  });
});
