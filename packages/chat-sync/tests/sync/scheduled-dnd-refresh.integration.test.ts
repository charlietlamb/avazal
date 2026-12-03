import { expect } from "bun:test";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { readPresences } from "@avazal/chat/repositories/members/presence";
import { RateBudgetsUnlimited } from "@avazal/chat/repositories/rate-budgets";
import { Database } from "@avazal/db/client";
import { chatPresence, chatWorkspace } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { toExternalId, toWorkspaceId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Clock, Effect, Option } from "effect";
import { ChatSync } from "../../src/services/chat-sync";
import { ProviderAccess } from "../../src/services/connections/provider-access";
import { refreshDnd } from "../../src/services/reconcile/dnd-refresh";
import { SyncStore } from "../../src/services/sync-store";
import { connect, drainJobs, harness, takeJobs } from "../harness";

const { alice, bob } = DEFAULT_WORKSPACE;
const HOUR = 3600;
const at = (seconds: number) => new Date(seconds * 1000);

const fixture = (slug: string, memberId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const fake = yield* SlackFake;
    const presence = yield* fake.presence(memberId);
    const now = Math.floor((yield* Clock.currentTimeMillis) / 1000);
    presence.schedule = { start: now - HOUR, end: now + HOUR };
    const linked = yield* connect(slug, alice);
    if (memberId !== alice) {
      yield* connect(`${slug}_member`, memberId, linked);
    }
    yield* drainJobs();
    const [workspace] = yield* Effect.promise(() =>
      db
        .select({ id: chatWorkspace.id })
        .from(chatWorkspace)
        .where(eq(chatWorkspace.organizationId, linked.organizationId))
    );
    if (workspace === undefined) {
      return yield* Effect.dieMessage("workspace missing");
    }
    const workspaceId = toWorkspaceId(workspace.id);
    const member = and(
      eq(chatPresence.workspaceId, workspaceId),
      eq(chatPresence.memberExternalId, memberId)
    );
    const read = Effect.promise(() =>
      db
        .select({
          start: chatPresence.dndScheduleStart,
          end: chatPresence.dndScheduleEnd,
          snoozed: chatPresence.dndUntil,
        })
        .from(chatPresence)
        .where(member)
    ).pipe(Effect.map(([row]) => row));
    const expire = Effect.promise(() =>
      db
        .update(chatPresence)
        .set({ dndScheduleEnd: at(now - 1), dndUntil: at(now + HOUR) })
        .where(member)
    );
    const age = Effect.promise(() =>
      db
        .update(chatPresence)
        .set({
          dndScheduleStart: null,
          dndScheduleEnd: null,
          dndScheduleObservedAt: at(now - HOUR),
        })
        .where(member)
    );
    const expireSnooze = Effect.promise(() =>
      db
        .update(chatPresence)
        .set({ dndUntil: at(now - 1), dndSnoozeObservedAt: at(now - 60) })
        .where(member)
    );
    const sweep = Effect.gen(function* () {
      const sync = yield* ChatSync;
      yield* sync.handle({ _tag: "ChatSweep" });
      return (yield* takeJobs).filter(
        (job) =>
          job._tag === "ChatPollPresence" && job.workspaceId === workspaceId
      );
    });
    return {
      fake,
      presence,
      now,
      read,
      expire,
      age,
      expireSnooze,
      sweep,
      workspaceId,
    };
  });

it.live(harness(true, {}, RateBudgetsUnlimited))(
  "Slack scheduled DND recovery",
  (it) => {
    it.effect(
      "refreshes an expired window with the connected user's token",
      () =>
        Effect.gen(function* () {
          const setup = yield* fixture("dnd_sweep_rollover", bob);
          const sync = yield* ChatSync;
          const { now, presence, fake } = setup;
          expect(yield* setup.sweep).toEqual([]);
          expect(yield* setup.read).toEqual({
            start: at(now - HOUR),
            end: at(now + HOUR),
            snoozed: null,
          });

          yield* setup.expire;
          presence.schedule = { start: now + 2 * HOUR, end: now + 10 * HOUR };
          const before = (yield* fake.requests()).length;
          const polls = yield* setup.sweep;
          expect(polls).toEqual([
            { _tag: "ChatPollPresence", workspaceId: setup.workspaceId },
          ]);
          yield* Effect.forEach(polls, sync.handle, { discard: true });
          expect(yield* setup.read).toEqual({
            start: at(now + 2 * HOUR),
            end: at(now + 10 * HOUR),
            snoozed: null,
          });
          expect(
            (yield* fake.requests())
              .slice(before)
              .filter(({ method }) => method === "dnd.info")
              .map(({ tokenUserId }) => tokenUserId)
          ).toEqual([bob]);
          const db = yield* Database;
          const [projected] = yield* Effect.promise(() =>
            readPresences(db, setup.workspaceId, [bob], at(now + 2 * HOUR))
          );
          expect(projected?.dndUntil).toEqual(at(now + 10 * HOUR));
          expect(yield* setup.sweep).toEqual([]);
          presence.schedule = undefined;
        })
    );

    it.effect(
      "recovers a missed snooze extension when the cached snooze expires",
      () =>
        Effect.gen(function* () {
          const setup = yield* fixture("dnd_sweep_snooze", alice);
          const sync = yield* ChatSync;
          const { now, presence } = setup;
          expect(yield* setup.sweep).toEqual([]);

          yield* setup.expireSnooze;
          presence.snoozeUntil = now + 2 * HOUR;
          const polls = yield* setup.sweep;
          expect(polls).toEqual([
            { _tag: "ChatPollPresence", workspaceId: setup.workspaceId },
          ]);
          yield* Effect.forEach(polls, sync.handle, { discard: true });
          expect((yield* setup.read)?.snoozed).toEqual(at(now + 2 * HOUR));
          expect(yield* setup.sweep).toEqual([]);
          presence.schedule = undefined;
          presence.snoozeUntil = undefined;
        })
    );

    it.effect(
      "retries a failed read on the next sweep, then clears a disabled schedule",
      () =>
        Effect.gen(function* () {
          const setup = yield* fixture("dnd_sweep_retry", alice);
          const sync = yield* ChatSync;
          yield* setup.expire;
          setup.presence.schedule = undefined;
          yield* setup.fake.refuseNext("dnd.info", "missing_scope");

          yield* Effect.forEach(yield* setup.sweep, sync.handle, {
            discard: true,
          });
          expect((yield* setup.read)?.end).toEqual(at(setup.now - 1));

          yield* Effect.forEach(yield* setup.sweep, sync.handle, {
            discard: true,
          });
          expect(yield* setup.read).toEqual({
            start: null,
            end: null,
            snoozed: null,
          });
          expect(yield* setup.sweep).toEqual([]);
        })
    );
    it.effect(
      "recovers a missed schedule and snooze even without a cached window",
      () =>
        Effect.gen(function* () {
          const setup = yield* fixture("dnd_sweep_missed", alice);
          const sync = yield* ChatSync;
          const { now, presence } = setup;
          yield* setup.age;
          presence.schedule = { start: now - HOUR, end: now + HOUR };
          presence.snoozeUntil = now + 2 * HOUR;
          yield* Effect.forEach(yield* setup.sweep, sync.handle, {
            discard: true,
          });
          expect(yield* setup.read).toEqual({
            start: at(now - HOUR),
            end: at(now + HOUR),
            snoozed: at(now + 2 * HOUR),
          });
          expect(yield* setup.sweep).toEqual([]);
          presence.schedule = undefined;
          presence.snoozeUntil = undefined;
        })
    );

    it.effect(
      "does not overwrite a schedule or snooze changed during the provider read",
      () =>
        Effect.gen(function* () {
          const setup = yield* fixture("dnd_sweep_race", alice);
          const { now } = setup;
          yield* setup.expire;
          setup.presence.schedule = {
            start: now + 2 * HOUR,
            end: now + 3 * HOUR,
          };
          const db = yield* Database;
          const access = yield* ProviderAccess;
          const store = yield* ChatStore;
          const workspace = yield* (yield* SyncStore).workspace(
            setup.workspaceId
          );
          if (Option.isNone(workspace)) {
            return yield* Effect.dieMessage("workspace missing");
          }
          yield* refreshDnd(
            db,
            {
              ...access,
              asAccount: (...args) =>
                access.asAccount(...args).pipe(
                  Effect.tap(() =>
                    Effect.flatMap(Clock.currentTimeMillis, (observed) =>
                      store.apply(setup.workspaceId, [
                        {
                          _tag: "PresenceSeen",
                          memberId: toExternalId(alice),
                          dndSchedule: {
                            start: at(now + 4 * HOUR),
                            end: at(now + 6 * HOUR),
                          },
                          dndUntil: at(now + HOUR),
                          at: new Date(observed + 1),
                        },
                      ])
                    )
                  )
                ),
            },
            store,
            workspace.value
          );
          expect(yield* setup.read).toEqual({
            start: at(now + 4 * HOUR),
            end: at(now + 6 * HOUR),
            snoozed: at(now + HOUR),
          });
          setup.presence.schedule = undefined;
        })
    );
  }
);
