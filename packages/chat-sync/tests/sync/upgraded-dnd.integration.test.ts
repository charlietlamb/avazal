import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatPresence } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { ChatIngest } from "../../src/services/ingest/ingest";
import { connect, drainJobs, harness, signed } from "../harness";

const { alice } = DEFAULT_WORKSPACE;
const HOUR = 3_600_000;

it.live(harness(true), 60_000)("Slack do not disturb after upgrade", (it) => {
  for (const { kind, snoozeOffset, observed, cleared } of [
    {
      kind: "legacy_schedule",
      snoozeOffset: 0,
      observed: false,
      cleared: true,
    },
    {
      kind: "legacy_manual_snooze",
      snoozeOffset: HOUR,
      observed: false,
      cleared: false,
    },
    {
      kind: "observed_snooze",
      snoozeOffset: 0,
      observed: true,
      cleared: false,
    },
  ]) {
    it.effect(
      `disabling the schedule handles a stored ${kind.replaceAll("_", " ")}`,
      () =>
        Effect.gen(function* () {
          const db = yield* Database;
          const fake = yield* SlackFake;
          const ingest = yield* ChatIngest;
          const { organizationId } = yield* connect(
            `dnd_upgrade_${kind}`,
            alice
          );
          yield* drainJobs();
          const at = yield* Clock.currentTimeMillis;
          const scheduleEnd = new Date(at + HOUR);
          const dndUntil = new Date(scheduleEnd.getTime() + snoozeOffset);
          const member = and(
            eq(chatPresence.organizationId, organizationId),
            eq(chatPresence.memberExternalId, alice)
          );
          yield* Effect.promise(() =>
            db
              .update(chatPresence)
              .set({
                dndUntil,
                dndScheduleStart: new Date(at - HOUR),
                dndScheduleEnd: scheduleEnd,
                dndScheduleObservedAt: null,
                dndSnoozeObservedAt: observed ? new Date(at - 1000) : null,
              })
              .where(member)
          );

          yield* ingest.receive(
            SLACK_PROVIDER_ID,
            signed(
              {
                type: "event_callback",
                team_id: fake.team.id,
                event_id: `Ev0DNDDISABLED_${kind}`,
                event_time: Math.ceil(at / 1000),
                authorizations: [{ user_id: alice, is_bot: false }],
                event: {
                  type: "dnd_updated_user",
                  user: alice,
                  dnd_status: { dnd_enabled: false },
                },
              },
              at
            ),
            { trusted: false }
          );
          yield* drainJobs();

          const [row] = yield* Effect.promise(() =>
            db
              .select({
                dndUntil: chatPresence.dndUntil,
                dndScheduleStart: chatPresence.dndScheduleStart,
                dndScheduleEnd: chatPresence.dndScheduleEnd,
              })
              .from(chatPresence)
              .where(member)
          );
          expect(row).toEqual({
            dndUntil: cleared ? null : dndUntil,
            dndScheduleStart: null,
            dndScheduleEnd: null,
          });
        })
    );
  }
});
