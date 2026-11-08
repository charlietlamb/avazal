import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatConversation, chatMessage } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { it } from "@avazal/testing/effect-test";
import { and, count, eq, isNull, max } from "drizzle-orm";
import { Config, Duration, Effect } from "effect";
import { connect, harness, runQueue } from "../harness";

const { alice, bob } = DEFAULT_WORKSPACE;
const CHANNELS = 12;
const MESSAGES_PER_CHANNEL = 30;
const SCREEN = 15;
const deadline = Config.integer("FIRST_SYNC_DEADLINE_SECONDS").pipe(
  Config.withDefault(60)
);

const channelId = (index: number) => `C0BUSY${String(index).padStart(2, "0")}`;

const seedBusyWorkspace = Effect.gen(function* () {
  const fake = yield* SlackFake;
  const newest = new Map<string, string>();
  for (let index = 0; index < CHANNELS; index += 1) {
    const channel = channelId(index);
    yield* fake.addConversation({
      id: channel,
      kind: index % 3 === 0 ? "private_channel" : "public_channel",
      name: `busy-${index}`,
      members: [alice, bob],
    });
    for (let message = 0; message < MESSAGES_PER_CHANNEL; message += 1) {
      const posted = yield* fake.post({
        channel,
        user: message % 2 === 0 ? alice : bob,
        text: `busy ${index} message ${message}`,
      });
      newest.set(channel, posted.ts);
    }
  }
  return newest;
});

const populated = (newest: ReadonlyMap<string, string>) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db
        .select({
          externalId: chatConversation.externalId,
          stored: count(chatMessage.externalId),
          latest: max(chatMessage.externalId),
        })
        .from(chatConversation)
        .innerJoin(
          chatMessage,
          and(
            eq(chatMessage.conversationId, chatConversation.id),
            isNull(chatMessage.deletedAt)
          )
        )
        .groupBy(chatConversation.externalId)
    );
    const ready = rows.filter(
      (row) => newest.get(row.externalId) === row.latest && row.stored >= SCREEN
    );
    return ready.length === newest.size;
  });

it.live(harness(false, { unlisted: true }), 30 * 60_000)(
  "first sync under the unlisted history throttle",
  (it) => {
    it.effect(
      "every active conversation shows its newest screen within the deadline",
      () =>
        Effect.gen(function* () {
          yield* (yield* SlackFake).setAutoEvents(false);
          const newest = yield* seedBusyWorkspace;
          yield* connect("first_sync_timing", alice);
          const elapsed = yield* runQueue(
            populated(newest),
            Duration.seconds(yield* deadline)
          );
          yield* Effect.logInfo("first sync populated").pipe(
            Effect.annotateLogs({
              conversations: CHANNELS,
              elapsedMs: Duration.toMillis(elapsed),
            })
          );
          expect([
            yield* populated(newest),
            Duration.toSeconds(elapsed) < (yield* deadline),
          ]).toEqual([true, true]);
        })
    );
  }
);
