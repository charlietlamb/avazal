import { describe, expect, test } from "bun:test";
import { pauseNotices } from "./pause-notice";
import type { Trigger, TriggerPause } from "./trigger";
import { TriggerId } from "./trigger-id";

const trigger = (
  paused: TriggerPause | null,
  ownerId = "u_owner"
): Trigger => ({
  id: TriggerId.make("trg_a"),
  name: "Support bugs",
  scope: "team",
  when: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
  agent: null,
  prompt: "Find the cause",
  ownerId,
  enabled: true,
  paused,
  lastRunAt: null,
});

const since = new Date(1000);

describe("pauseNotices", () => {
  test("tells the owner once per pause, keyed by when it paused", () => {
    const paused = trigger({ reason: "key_broken", until: null, since });
    const [notice, ...rest] = pauseNotices([paused, paused], "u_owner");
    expect(notice).toMatchObject({
      id: "trigger:trg_a:paused:1000",
      reason: "agent",
      title: "Support bugs paused",
      body: "Key revoked",
      at: since,
    });
    expect(rest.map(({ id }) => id)).toEqual([notice?.id]);
  });

  test("a later pause is a new notice, reading Until midnight for the cap", () => {
    const [notice] = pauseNotices(
      [
        trigger({
          reason: "daily_limit",
          until: new Date(9000),
          since: new Date(2000),
        }),
      ],
      "u_owner"
    );
    expect(notice?.id).toBe("trigger:trg_a:paused:2000");
    expect(notice?.body).toBe("Until midnight");
  });

  test("nobody but the owner hears, and a running trigger says nothing", () => {
    expect(
      pauseNotices(
        [
          trigger({ reason: "key_broken", until: null, since }, "u_other"),
          trigger(null),
        ],
        "u_owner"
      )
    ).toEqual([]);
  });
});
