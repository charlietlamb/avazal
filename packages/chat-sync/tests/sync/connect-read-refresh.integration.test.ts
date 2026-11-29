import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMembership,
  chatWorkspace,
} from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { tsToDate } from "@avazal/slack/mapping/ts";
import { it } from "@avazal/testing/effect-test";
import { and, eq, isNotNull } from "drizzle-orm";
import { Effect } from "effect";
import { connect, drainJobs, harness } from "../harness";

const { alice, bob } = DEFAULT_WORKSPACE;
const QUIET_CHANNELS = 40;
const BUSY = "C0READBUSY";
const MESSAGES = 5;
const READ_THROUGH = 1;

const quietChannel = (index: number) =>
  `C0QUIET${String(index).padStart(2, "0")}`;

const seed = Effect.gen(function* () {
  const fake = yield* SlackFake;
  for (let index = 0; index < QUIET_CHANNELS; index += 1) {
    yield* fake.addConversation({
      id: quietChannel(index),
      kind: "public_channel",
      name: `quiet-${index}`,
      members: [alice, bob],
    });
  }
  yield* fake.addConversation({
    id: BUSY,
    kind: "public_channel",
    name: "busy",
    members: [alice, bob],
  });
  const posted: string[] = [];
  for (let index = 0; index < MESSAGES; index += 1) {
    posted.push(
      (yield* fake.post({ channel: BUSY, user: bob, text: `busy ${index}` })).ts
    );
  }
  const readTs = posted[READ_THROUGH] ?? "";
  yield* fake.setLastRead(BUSY, alice, readTs);
  return readTs;
});

const workspaceOf = (organizationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({ id: chatWorkspace.id })
        .from(chatWorkspace)
        .where(eq(chatWorkspace.organizationId, organizationId))
    );
    return row?.id ?? "";
  });

const messagedChannels = (workspaceId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db
        .select({ externalId: chatConversation.externalId })
        .from(chatConversation)
        .where(
          and(
            eq(chatConversation.workspaceId, workspaceId),
            isNotNull(chatConversation.latestMessageAt)
          )
        )
    );
    return new Set(rows.map((row) => row.externalId));
  });

const readCursor = (workspaceId: string, externalId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({ lastReadAt: chatMembership.lastReadAt })
        .from(chatMembership)
        .innerJoin(
          chatConversation,
          eq(chatConversation.id, chatMembership.conversationId)
        )
        .where(
          and(
            eq(chatConversation.workspaceId, workspaceId),
            eq(chatConversation.externalId, externalId)
          )
        )
    );
    return row?.lastReadAt ?? null;
  });

it.live(harness(true), 120_000)("read cursors on connect", (it) => {
  it.effect(
    "asks Slack for read cursors only where messages are stored, and still keeps them",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        yield* fake.setAutoEvents(false);
        const readTs = yield* seed;
        const before = (yield* fake.requests()).length;
        const { organizationId } = yield* connect(
          "connect_read_refresh",
          alice
        );
        yield* drainJobs(2000);
        const workspaceId = yield* workspaceOf(organizationId);

        const asked = (yield* fake.requests())
          .slice(before)
          .filter((request) => request.method === "conversations.info")
          .map((request) => String(request.params.channel));
        const messaged = yield* messagedChannels(workspaceId);
        expect(messaged.has(BUSY)).toBe(true);
        expect(asked.filter((channel) => !messaged.has(channel))).toEqual([]);
        expect(asked.filter((channel) => channel === BUSY)).toHaveLength(1);
        expect(yield* readCursor(workspaceId, BUSY)).toEqual(tsToDate(readTs));
      })
  );
});
