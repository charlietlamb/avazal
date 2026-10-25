import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat-ids";
import { mergePresence, type PresenceRecord } from "./presence-merge";

const maya = ExternalId.make("U0MAYA");
const now = new Date("2026-10-25T12:00:00Z");
const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000);
const blank: PresenceRecord = {
  avazalSeenAt: null,
  providerState: null,
  providerCheckedAt: null,
  inCall: false,
  dndUntil: null,
};

describe("mergePresence", () => {
  test("a fresh Avazal heartbeat wins", () => {
    expect(
      mergePresence(
        maya,
        {
          ...blank,
          avazalSeenAt: ago(30),
          providerState: "away",
          providerCheckedAt: ago(10),
        },
        now
      )
    ).toEqual({
      memberId: maya,
      state: "active",
      source: "avazal",
      inCall: false,
      dndUntil: null,
      checkedAt: ago(30),
    });
  });

  test("otherwise a provider check within five minutes", () => {
    expect(
      mergePresence(
        maya,
        { ...blank, providerState: "away", providerCheckedAt: ago(240) },
        now
      ).state
    ).toBe("away");
  });

  test("stale data is unknown and past snoozes drop", () => {
    const merged = mergePresence(
      maya,
      {
        ...blank,
        providerState: "active",
        providerCheckedAt: ago(600),
        dndUntil: ago(1),
      },
      now
    );
    expect(merged.state).toBe("unknown");
    expect(merged.dndUntil).toBeNull();
  });

  test("a future snooze is kept", () => {
    const until = new Date(now.getTime() + 3_600_000);
    expect(
      mergePresence(maya, { ...blank, dndUntil: until }, now).dndUntil
    ).toEqual(until);
  });
});
