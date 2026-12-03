import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatPresence, chatWorkspace } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { ChatIngest } from "../../src/services/ingest/ingest";
import { connect, drainJobs, harness, signed } from "../harness";

const { alice } = DEFAULT_WORKSPACE;
const HOUR = 3600;

const presenceFor = (organizationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({
          dndUntil: chatPresence.dndUntil,
          dndScheduleStart: chatPresence.dndScheduleStart,
          dndScheduleEnd: chatPresence.dndScheduleEnd,
        })
        .from(chatPresence)
        .innerJoin(
          chatWorkspace,
          eq(chatWorkspace.id, chatPresence.workspaceId)
        )
        .where(
          and(
            eq(chatWorkspace.organizationId, organizationId),
            eq(chatPresence.memberExternalId, alice)
          )
        )
    );
    return row;
  });

const connectAndSync = (slug: string) =>
  Effect.gen(function* () {
    const { organizationId } = yield* connect(slug, alice);
    yield* drainJobs();
    return organizationId;
  });

it.live(harness(true), 60_000)("Slack do not disturb at connect", (it) => {
  it.effect("a snooze running when the user connects holds notices", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const now = Math.floor((yield* Clock.currentTimeMillis) / 1000);
      const presence = yield* fake.presence(alice);
      presence.snoozeUntil = now + HOUR;
      const row = yield* presenceFor(
        yield* connectAndSync("dnd_connect_snooze")
      );
      presence.snoozeUntil = undefined;
      expect(row?.dndUntil).toEqual(new Date((now + HOUR) * 1000));
    })
  );

  it.effect("a schedule read at connect is stored for the notice lookup", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const now = Math.floor((yield* Clock.currentTimeMillis) / 1000);
      const presence = yield* fake.presence(alice);
      presence.schedule = { start: now + HOUR, end: now + 9 * HOUR };
      const row = yield* presenceFor(
        yield* connectAndSync("dnd_connect_schedule")
      );
      presence.schedule = undefined;
      expect(row).toEqual({
        dndUntil: null,
        dndScheduleStart: new Date((now + HOUR) * 1000),
        dndScheduleEnd: new Date((now + 9 * HOUR) * 1000),
      });
    })
  );

  it.effect("a schedule-only event does not erase the user's snooze", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const ingest = yield* ChatIngest;
      const at = yield* Clock.currentTimeMillis;
      const now = Math.floor(at / 1000);
      const presence = yield* fake.presence(alice);
      presence.snoozeUntil = now + HOUR;
      const organizationId = yield* connectAndSync("dnd_partial_event");
      const eventTime = Math.ceil((yield* Clock.currentTimeMillis) / 1000);
      presence.snoozeUntil = undefined;
      yield* ingest.receive(
        SLACK_PROVIDER_ID,
        signed(
          {
            type: "event_callback",
            team_id: fake.team.id,
            event_id: "Ev0DNDSCHEDULE",
            event_time: eventTime,
            authorizations: [{ user_id: alice, is_bot: false }],
            event: {
              type: "dnd_updated_user",
              user: alice,
              dnd_status: {
                dnd_enabled: true,
                next_dnd_start_ts: now - HOUR,
                next_dnd_end_ts: now + 2 * HOUR,
              },
            },
          },
          at
        ),
        { trusted: false }
      );
      yield* drainJobs();
      expect(yield* presenceFor(organizationId)).toEqual({
        dndUntil: new Date((now + HOUR) * 1000),
        dndScheduleStart: new Date((now - HOUR) * 1000),
        dndScheduleEnd: new Date((now + 2 * HOUR) * 1000),
      });
    })
  );
});
