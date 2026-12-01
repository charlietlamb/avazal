import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatPresence, chatWorkspace } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { connect, drainJobs, harness } from "../harness";

const { alice } = DEFAULT_WORKSPACE;
const HOUR = 3600;

const presenceAfterConnect = (slug: string) =>
  Effect.gen(function* () {
    const linked = yield* connect(slug, alice);
    yield* drainJobs();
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
            eq(chatWorkspace.organizationId, linked.organizationId),
            eq(chatPresence.memberExternalId, alice)
          )
        )
    );
    return row;
  });

it.live(harness(true), 60_000)("Slack do not disturb at connect", (it) => {
  it.effect("a snooze running when the user connects holds notices", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const now = Math.floor((yield* Clock.currentTimeMillis) / 1000);
      const presence = yield* fake.presence(alice);
      presence.snoozeUntil = now + HOUR;
      const row = yield* presenceAfterConnect("dnd_connect_snooze");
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
      const row = yield* presenceAfterConnect("dnd_connect_schedule");
      presence.schedule = undefined;
      expect(row).toEqual({
        dndUntil: null,
        dndScheduleStart: new Date((now + HOUR) * 1000),
        dndScheduleEnd: new Date((now + 9 * HOUR) * 1000),
      });
    })
  );
});
