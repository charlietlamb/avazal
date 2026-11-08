import { expect } from "bun:test";
import { ChatConversations } from "@avazal/chat/repositories/sealing/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatConversationMember,
  chatEmoji,
  chatUsergroup,
  chatWorkspace,
} from "@avazal/db/schema";
import { type Envelope, SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { type ChatWorkspaceId, toWorkspaceId } from "@avazal/schema/chat/ids";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { and, asc, eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { ChatIngest } from "../../src/services/ingest/ingest";
import { connect, drainJobs, harness, signed } from "../harness";

const { alice, bob, general } = DEFAULT_WORKSPACE;
const LAUNCH = "C0LAUNCH";

const connected = (slug: string) =>
  Effect.gen(function* () {
    const linked = yield* connect(slug, alice);
    yield* drainJobs();
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({ id: chatWorkspace.id })
        .from(chatWorkspace)
        .where(eq(chatWorkspace.organizationId, linked.organizationId))
    );
    return toWorkspaceId(row?.id);
  });

const deliver = (envelope: Envelope) =>
  Effect.gen(function* () {
    const ingest = yield* ChatIngest;
    yield* ingest.receive(
      SLACK_PROVIDER_ID,
      signed(envelope, yield* Clock.currentTimeMillis),
      { trusted: false }
    );
    yield* drainJobs();
  });

const callAs = (
  userId: string,
  method: string,
  params: Record<string, string>
) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const token = yield* fake.grantToken(userId);
    yield* Effect.promise(() =>
      fetch(`${fake.apiUrl}/${method}`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        body: new URLSearchParams(params),
      })
    );
  });

const rosterOf = (workspaceId: ChatWorkspaceId, externalId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db
        .select({ member: chatConversationMember.memberExternalId })
        .from(chatConversationMember)
        .innerJoin(
          chatConversation,
          eq(chatConversation.id, chatConversationMember.conversationId)
        )
        .where(
          and(
            eq(chatConversation.workspaceId, workspaceId),
            eq(chatConversation.externalId, externalId)
          )
        )
        .orderBy(asc(chatConversationMember.memberExternalId))
    );
    return rows.map((row) => row.member);
  });

const conversationOf = (workspaceId: ChatWorkspaceId, externalId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const rows = yield* Effect.promise(() =>
      db
        .select({
          workspaceId: chatConversation.workspaceId,
          externalId: chatConversation.externalId,
          name: chatConversation.name,
          topic: chatConversation.topic,
          archived: chatConversation.isArchived,
        })
        .from(chatConversation)
        .where(
          and(
            eq(chatConversation.workspaceId, workspaceId),
            eq(chatConversation.externalId, externalId)
          )
        )
    );
    const [row] = yield* sealed.open(ChatConversations, rows);
    return {
      name: row?.name,
      topic: row?.topic,
      archived: row?.archived,
    };
  });

const captured = <A, E, R>(run: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const before = (yield* fake.emitted()).length;
    yield* run;
    return (yield* fake.emitted()).slice(before);
  });

it.live(harness(true), 120_000)("event parity against slack-fake", (it) => {
  it.effect("connect imports workspace emoji images and aliases", () =>
    Effect.gen(function* () {
      const workspaceId = yield* connected("parity_emoji");
      const db = yield* Database;
      const emoji = yield* Effect.promise(() =>
        db
          .select({
            name: chatEmoji.name,
            url: chatEmoji.url,
            aliasFor: chatEmoji.aliasFor,
          })
          .from(chatEmoji)
          .where(eq(chatEmoji.workspaceId, workspaceId))
          .orderBy(asc(chatEmoji.name))
      );
      expect(emoji).toEqual([
        { name: "parrot", url: null, aliasFor: "partyparrot" },
        {
          name: "partyparrot",
          url: "https://emoji.slack-edge.com/fake/partyparrot.gif",
          aliasFor: null,
        },
      ]);
    })
  );

  it.effect(
    "connect fills the roster of every channel, not only group DMs",
    () =>
      Effect.gen(function* () {
        const workspaceId = yield* connected("parity_roster");
        expect(yield* rosterOf(workspaceId, general)).toEqual([alice, bob]);
      })
  );

  it.effect("joins and leaves keep a channel roster live", () =>
    Effect.gen(function* () {
      const workspaceId = yield* connected("parity_roster_live");
      const fake = yield* SlackFake;
      yield* fake.setAutoEvents(false);
      yield* fake.addUser({ id: "U0CAROL", name: "carol", realName: "Carol" });
      const joined = yield* fake.join({ channel: general, user: "U0CAROL" });
      yield* deliver(joined);
      const afterJoin = yield* rosterOf(workspaceId, general);
      const left = yield* fake.leave({ channel: general, user: "U0CAROL" });
      yield* deliver(left);
      expect([afterJoin, yield* rosterOf(workspaceId, general)]).toEqual([
        [alice, bob, "U0CAROL"],
        [alice, bob],
      ]);
    })
  );

  it.effect(
    "topic, rename, archive and unarchive refresh the conversation",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        yield* fake.addConversation({
          id: LAUNCH,
          kind: "public_channel",
          name: "launch",
          members: [alice, bob],
        });
        const workspaceId = yield* connected("parity_channel_state");
        yield* fake.setAutoEvents(false);
        const steps = [
          ["conversations.setTopic", { channel: LAUNCH, topic: "Ship Friday" }],
          ["conversations.rename", { channel: LAUNCH, name: "launch-week" }],
          ["conversations.archive", { channel: LAUNCH }],
          ["conversations.unarchive", { channel: LAUNCH }],
        ] as const;
        const seen: unknown[] = [];
        for (const [method, params] of steps) {
          for (const envelope of yield* captured(
            callAs(alice, method, params)
          )) {
            yield* deliver(envelope);
          }
          seen.push(yield* conversationOf(workspaceId, LAUNCH));
        }
        expect(seen).toEqual([
          { name: "launch", topic: "Ship Friday", archived: false },
          { name: "launch-week", topic: "Ship Friday", archived: false },
          { name: "launch-week", topic: "Ship Friday", archived: true },
          { name: "launch-week", topic: "Ship Friday", archived: false },
        ]);
      })
  );

  it.effect("a usergroup event refreshes the usergroups", () =>
    Effect.gen(function* () {
      const workspaceId = yield* connected("parity_usergroups");
      const fake = yield* SlackFake;
      yield* fake.addUsergroup({
        id: "S0LAUNCH",
        handle: "launch",
        name: "Launch",
        description: "",
        users: [alice, bob],
      });
      const { envelope } = yield* fake.pushEvent({
        type: "subteam_created",
        subteam: { id: "S0LAUNCH" },
      });
      yield* deliver(envelope);
      const db = yield* Database;
      const groups = yield* Effect.promise(() =>
        db
          .select({ id: chatUsergroup.externalId })
          .from(chatUsergroup)
          .where(eq(chatUsergroup.workspaceId, workspaceId))
      );
      expect(groups.map((group) => group.id)).toContain("S0LAUNCH");
    })
  );
});
