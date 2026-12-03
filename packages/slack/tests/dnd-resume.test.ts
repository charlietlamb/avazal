import { expect, test } from "bun:test";
import { type ChatProviderError, Rejected } from "@avazal/chat/domain/errors";
import { toExternalId } from "@avazal/schema/chat/ids";
import { Effect, Schema } from "effect";
import { makePresence } from "../src/provider/reads/slack-presence";
import type { DndStatus } from "../src/schemas/events/inner-events";
import type { SlackMethod } from "../src/transport/tiers";
import type { SessionCall } from "../src/transport/wire";

const NOW = 1_800_000_000;
const ACTIVE = {
  dnd_enabled: true,
  next_dnd_start_ts: NOW - 3600,
  next_dnd_end_ts: NOW + 3600,
};
const SNOOZED = { snooze_enabled: true, snooze_endtime: NOW + 1800 };
const END_FAILED = new Rejected({
  reason: "snooze_end_failed",
  code: "snooze_end_failed",
});

const simulate = (
  latest: DndStatus,
  snoozeEndError: Rejected | null = END_FAILED
) => {
  const methods: SlackMethod[] = [];
  const statuses: DndStatus[] = [{ ...ACTIVE, ...SNOOZED }, latest];
  const read: SessionCall<ChatProviderError> = (method, _params, schema) =>
    Effect.sync(() => {
      methods.push(method);
      return {
        result: Schema.decodeUnknownSync(schema)(statuses.shift()),
        self: toExternalId("U1"),
      };
    });
  const { setDnd } = makePresence({
    now: Effect.succeed(new Date(NOW * 1000)),
    read,
    write: (method) =>
      Effect.suspend(() => {
        methods.push(method);
        return method === "dnd.endSnooze" && snoozeEndError !== null
          ? Effect.fail(snoozeEndError)
          : Effect.void;
      }),
  });
  return { methods, resume: Effect.runPromise(Effect.either(setDnd(null))) };
};

test("resume does not end a future schedule returned after clearing the snooze", async () => {
  const { methods, resume } = simulate(
    {
      dnd_enabled: true,
      next_dnd_start_ts: NOW + 3600,
      next_dnd_end_ts: NOW + 7200,
      snooze_enabled: false,
    },
    null
  );
  expect(await resume).toMatchObject({ _tag: "Right" });
  expect(methods).toEqual(["dnd.info", "dnd.endSnooze", "dnd.info"]);
});

test("resume continues to end the schedule if Slack confirms the snooze already ended", async () => {
  const { methods, resume } = simulate({ ...ACTIVE, snooze_enabled: false });
  expect(await resume).toMatchObject({ _tag: "Right" });
  expect(methods).toEqual([
    "dnd.info",
    "dnd.endSnooze",
    "dnd.info",
    "dnd.endDnd",
  ]);
});

test.each([
  ACTIVE,
  { ...ACTIVE, ...SNOOZED },
])("resume does not swallow a snooze failure without confirmation", async (status) => {
  const { methods, resume } = simulate(status);
  expect(await resume).toMatchObject({ _tag: "Left", left: END_FAILED });
  expect(methods).toEqual(["dnd.info", "dnd.endSnooze", "dnd.info"]);
});
