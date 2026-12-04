import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatAccount, chatMembership } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { it } from "@avazal/testing/effect-test";
import { and, eq, isNull } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { ChatApiHarness } from "./chat-read-harness";
import { connectSlack, json, SLACK } from "./chat-write-harness";

const joinedRows = (conversationId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ accountId: chatMembership.accountId })
        .from(chatMembership)
        .where(
          and(
            eq(chatMembership.conversationId, conversationId),
            isNull(chatMembership.leftAt)
          )
        )
    )
  );

interface DirectoryRow {
  readonly conversation: {
    readonly archived: boolean;
    readonly externalId: string;
    readonly id: string;
    readonly name: string;
  };
  readonly joined: boolean;
  readonly memberCount: number;
}

const names = (members: readonly { readonly name: string }[]) =>
  members.map((member) => member.name);

it.live(ChatApiHarness, 180_000)(
  "chat channels, people and search api",
  (it) => {
    it.effect(
      "the directory lists joined and unjoined channels and joins one",
      () =>
        Effect.gen(function* () {
          const fake = yield* SlackFake;
          yield* fake.addConversation({
            id: "C0LOBBY",
            kind: "public_channel",
            name: "lobby",
            members: [SLACK.alice, SLACK.bob],
            purpose: "Say hi",
          });
          const { call, workspaceId, memberId } =
            yield* connectSlack("dir-join");
          const listed = yield* call(
            `/v1/chat/workspaces/${workspaceId}/conversations`
          );
          expect(listed.status).toBe(200);
          const rows: readonly DirectoryRow[] = listed.body.channels;
          const summary = rows.map((row) => ({
            name: row.conversation.name,
            joined: row.joined,
            memberCount: row.memberCount,
          }));
          expect(summary).toContainEqual({
            name: "general",
            joined: true,
            memberCount: 3,
          });
          expect(summary).toContainEqual({
            name: "lobby",
            joined: false,
            memberCount: 2,
          });
          expect(summary.some((row) => row.name === "secret")).toBe(false);
          const lobby = rows.find((row) => row.conversation.name === "lobby");
          const filtered = yield* call(
            `/v1/chat/workspaces/${workspaceId}/conversations?query=say`
          );
          expect(
            filtered.body.channels.map(
              (row: DirectoryRow) => row.conversation.name
            )
          ).toEqual(["lobby"]);
          const joined = yield* call(
            `/v1/chat/conversations/${lobby?.conversation.id}/join`,
            json("POST")
          );
          expect(joined.status).toBe(204);
          expect(
            (yield* fake.conversation("C0LOBBY"))?.members.has(memberId)
          ).toBe(true);
          expect(yield* joinedRows(lobby?.conversation.id ?? "")).toHaveLength(
            1
          );
          const left = yield* call(
            `/v1/chat/conversations/${lobby?.conversation.id}/leave`,
            json("POST")
          );
          expect(left.status).toBe(204);
          expect(
            (yield* fake.conversation("C0LOBBY"))?.members.has(memberId)
          ).toBe(false);
          const general = rows.find(
            (row) => row.conversation.name === "general"
          );
          const refused = yield* call(
            `/v1/chat/conversations/${general?.conversation.id}/leave`,
            json("POST")
          );
          expect(refused).toEqual({
            status: 422,
            body: {
              _tag: "ChatRejected",
              code: "cant_leave_general",
              reason: "Everyone stays in the general channel",
            },
          });
        }).pipe(Effect.scoped)
    );

    it.effect("create, edit, archive and unarchive a channel", () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const { call, workspaceId, memberId } =
          yield* connectSlack("dir-create");
        const created = yield* call(
          `/v1/chat/workspaces/${workspaceId}/conversations`,
          json("POST", { name: "launch-q4", purpose: "Launch checklist" })
        );
        expect(created.status).toBe(201);
        expect({
          kind: created.body.kind,
          name: created.body.name,
          purpose: created.body.purpose,
        }).toEqual({
          kind: "channel",
          name: "launch-q4",
          purpose: "Launch checklist",
        });
        const fakeChannel = yield* fake.conversation(created.body.externalId);
        expect(fakeChannel?.members.has(memberId)).toBe(true);
        const taken = yield* call(
          `/v1/chat/workspaces/${workspaceId}/conversations`,
          json("POST", { name: "launch-q4" })
        );
        expect(taken.body).toEqual({
          _tag: "ChatRejected",
          code: "name_taken",
          reason: "That name is already taken",
        });
        const badName = yield* call(
          `/v1/chat/workspaces/${workspaceId}/conversations`,
          json("POST", { name: "Launch Q4" })
        );
        expect(badName.status).toBe(400);
        const edited = yield* call(
          `/v1/chat/conversations/${created.body.id}`,
          json("PATCH", {
            name: "launch-q4-final",
            topic: "Ship Friday",
            purpose: "Everything about the launch",
          })
        );
        expect(edited.status).toBe(200);
        expect({
          name: edited.body.conversation.name,
          topic: edited.body.conversation.topic,
          purpose: edited.body.conversation.purpose,
          memberCount: edited.body.memberCount,
          createdBy: edited.body.createdBy?.externalId,
        }).toEqual({
          name: "launch-q4-final",
          topic: "Ship Friday",
          purpose: "Everything about the launch",
          memberCount: 0,
          createdBy: memberId,
        });
        expect({
          name: fakeChannel?.name,
          topic: fakeChannel?.topic,
          purpose: fakeChannel?.purpose,
        }).toEqual({
          name: "launch-q4-final",
          topic: "Ship Friday",
          purpose: "Everything about the launch",
        });
        const archived = yield* call(
          `/v1/chat/conversations/${created.body.id}/archive`,
          json("POST")
        );
        expect(archived.status).toBe(204);
        expect(fakeChannel?.archived).toBe(true);
        const detail = yield* call(`/v1/chat/conversations/${created.body.id}`);
        expect(detail.body.conversation.archived).toBe(true);
        const unarchived = yield* call(
          `/v1/chat/conversations/${created.body.id}/unarchive`,
          json("POST")
        );
        expect(unarchived.status).toBe(204);
        expect(fakeChannel?.archived).toBe(false);
      }).pipe(Effect.scoped)
    );

    it.effect("members are listed, invited and removed", () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const { call, workspaceId, conversationOf } =
          yield* connectSlack("dir-members");
        const general = conversationOf(SLACK.general);
        const listed = yield* call(`/v1/chat/conversations/${general}/members`);
        expect(listed.status).toBe(200);
        expect(names(listed.body.members)).toEqual(
          expect.arrayContaining(["Alice Archer", "Bob Baker", "dir-members"])
        );
        const created = yield* call(
          `/v1/chat/workspaces/${workspaceId}/conversations`,
          json("POST", { name: "pairing", private: true })
        );
        expect(created.body.kind).toBe("private");
        const invited = yield* call(
          `/v1/chat/conversations/${created.body.id}/members`,
          json("POST", { memberIds: [SLACK.bob] })
        );
        expect(names(invited.body.members)).toEqual([
          "Bob Baker",
          "dir-members",
        ]);
        expect(
          (yield* fake.conversation(created.body.externalId))?.members.has(
            SLACK.bob
          )
        ).toBe(true);
        const removed = yield* call(
          `/v1/chat/conversations/${created.body.id}/members/${SLACK.bob}`,
          json("DELETE")
        );
        expect(names(removed.body.members)).toEqual(["dir-members"]);
      }).pipe(Effect.scoped)
    );

    it.effect("direct messages open, group DMs are titled from members", () =>
      Effect.gen(function* () {
        const { call, workspaceId, dm } = yield* connectSlack("dir-dm");
        const single = yield* call(
          `/v1/chat/workspaces/${workspaceId}/dms`,
          json("POST", { memberIds: [SLACK.bob] })
        );
        expect(single.status).toBe(200);
        expect({
          kind: single.body.kind,
          externalId: single.body.externalId,
        }).toEqual({ kind: "dm", externalId: dm });
        const group = yield* call(
          `/v1/chat/workspaces/${workspaceId}/dms`,
          json("POST", { memberIds: [SLACK.alice, SLACK.bob] })
        );
        expect({ kind: group.body.kind, name: group.body.name }).toEqual({
          kind: "group",
          name: "Alice, Bob",
        });
        const sidebar = yield* call(
          `/v1/chat/sidebar?workspaceId=${workspaceId}`
        );
        const groupRow = sidebar.body.rows.find(
          (row: { readonly conversation: { readonly id: string } }) =>
            row.conversation.id === group.body.id
        );
        expect(groupRow?.conversation.name).toBe("Alice, Bob");
        expect(groupRow?.groupMemberIds).toEqual(
          expect.arrayContaining([SLACK.alice, SLACK.bob])
        );
      }).pipe(Effect.scoped)
    );

    it.effect(
      "group writes recheck grants after the account was rendered",
      () =>
        Effect.gen(function* () {
          const { call, workspaceId } = yield* connectSlack(
            "group-scope-revoked"
          );
          const db = yield* Database;
          yield* Effect.promise(() =>
            db
              .update(chatAccount)
              .set({ scope: "usergroups:read" })
              .where(eq(chatAccount.workspaceId, workspaceId))
          );
          const response = yield* call(
            `/v1/chat/workspaces/${workspaceId}/usergroups`,
            json("POST", {
              _tag: "Create",
              name: "Not created",
              handle: "not-created",
              description: "",
            })
          );
          expect(response.status).toBe(422);
          expect(response.body.reason).toBe(
            "Reconnect Slack to grant usergroups:write"
          );
          const groups = yield* call(
            `/v1/chat/workspaces/${workspaceId}/usergroups`
          );
          expect(
            groups.body.usergroups.some(
              (group: { handle: string }) => group.handle === "not-created"
            )
          ).toBe(false);
        }).pipe(Effect.scoped)
    );
    it.effect("usergroups and the Slack system member come from the sync", () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        yield* fake.addUsergroup({
          id: "S0ENG",
          handle: "eng",
          name: "Engineering",
          description: "Everyone who ships",
          users: [SLACK.alice, SLACK.bob],
        });
        const { call, workspaceId } = yield* connectSlack("dir-groups");
        const groups = yield* call(
          `/v1/chat/workspaces/${workspaceId}/usergroups`
        );
        expect(groups.status).toBe(200);
        expect(groups.body.usergroups).toContainEqual({
          disabled: false,
          externalId: "S0ENG",
          handle: "eng",
          name: "Engineering",
          description: "Everyone who ships",
          memberIds: [SLACK.alice, SLACK.bob],
        });
        expect(names(groups.body.members)).toEqual(
          expect.arrayContaining(["Alice Archer", "Bob Baker"])
        );
        const system = yield* call(
          `/v1/chat/workspaces/${workspaceId}/members/USLACK`
        );
        expect({
          name: system.body.member.name,
          kind: system.body.member.kind,
        }).toEqual({ name: "Slack", kind: "system" });
        const everyone = yield* call(
          `/v1/chat/workspaces/${workspaceId}/members?limit=500`
        );
        expect(names(everyone.body)).toEqual(
          expect.arrayContaining(["Alice Archer", "Bob Baker", "Slack"])
        );
      }).pipe(Effect.scoped)
    );

    it.effect(
      "status, pause notifications, away and profile write through",
      () =>
        Effect.gen(function* () {
          const fake = yield* SlackFake;
          const { call, workspaceId, memberId } = yield* connectSlack("dir-me");
          const expiresAt = new Date(Date.now() + 3_600_000);
          expiresAt.setMilliseconds(0);
          const status = yield* call(
            `/v1/chat/workspaces/${workspaceId}/me/status`,
            json("PUT", {
              emoji: ":palm_tree:",
              text: "On holiday",
              expiresAt: expiresAt.toISOString(),
            })
          );
          expect(status.status).toBe(200);
          expect(status.body.member.status).toEqual({
            emoji: ":palm_tree:",
            text: "On holiday",
            expiresAt: expiresAt.toISOString(),
          });
          const profile = (yield* fake.user(memberId))?.profile;
          expect(profile).toMatchObject({
            status_text: "On holiday",
            status_emoji: ":palm_tree:",
          });
          const cleared = yield* call(
            `/v1/chat/workspaces/${workspaceId}/me/status`,
            json("PUT", { emoji: null, text: "", expiresAt: null })
          );
          expect(cleared.body.member.status).toBeNull();
          const until = new Date(Date.now() + 30 * 60_000);
          const paused = yield* call(
            `/v1/chat/workspaces/${workspaceId}/me/dnd`,
            json("PUT", { until: until.toISOString() })
          );
          expect(paused.status).toBe(200);
          const snoozeUntil = (yield* fake.presence(memberId)).snoozeUntil;
          expect(snoozeUntil).toBeGreaterThan(0);
          expect(snoozeUntil).toBe(
            Date.parse(paused.body.presence.dndUntil) / 1000
          );
          const resumed = yield* call(
            `/v1/chat/workspaces/${workspaceId}/me/dnd`,
            json("PUT", { until: null })
          );
          expect(resumed.body.presence.dndUntil).toBeNull();
          expect((yield* fake.presence(memberId)).snoozeUntil).toBeUndefined();
          const away = yield* call(
            `/v1/chat/workspaces/${workspaceId}/me/presence`,
            json("PUT", { state: "away" })
          );
          expect(away.body.presence.state).toBe("away");
          expect((yield* fake.presence(memberId)).away).toBe(true);
          const edited = yield* call(
            `/v1/chat/workspaces/${workspaceId}/me/profile`,
            json("PUT", { title: "Design engineer", pronouns: "they/them" })
          );
          expect({
            title: edited.body.member.title,
            pronouns: edited.body.member.pronouns,
          }).toEqual({ title: "Design engineer", pronouns: "they/them" });
        }).pipe(Effect.scoped)
    );

    it.effect(
      "snooze overlap and resume respect the active Slack schedule",
      () =>
        Effect.gen(function* () {
          const fake = yield* SlackFake;
          const { call, workspaceId, memberId } =
            yield* connectSlack("dir-dnd");
          const now = Math.floor((yield* Clock.currentTimeMillis) / 1000);
          const presence = yield* fake.presence(memberId);
          const dnd = `/v1/chat/workspaces/${workspaceId}/me/dnd`;

          presence.schedule = { start: now - 3600, end: now + 3600 };
          const paused = yield* call(
            dnd,
            json("PUT", { until: new Date((now + 1800) * 1000).toISOString() })
          );
          expect(paused.status).toBe(200);
          expect(paused.body.presence.dndUntil).toBe(
            new Date((now + 3600) * 1000).toISOString()
          );
          expect(presence.snoozeUntil ?? 0).toBeGreaterThan(now);

          const scheduled = yield* call(dnd, json("PUT", { until: null }));
          expect(scheduled.status).toBe(200);
          expect(scheduled.body.presence.dndUntil).toBeNull();
          expect(presence.schedule).toBeUndefined();
          expect(presence.snoozeUntil).toBeUndefined();

          presence.schedule = { start: now - 3600, end: now + 3600 };
          const scheduleOnly = yield* call(dnd, json("PUT", { until: null }));
          expect(scheduleOnly.status).toBe(200);
          expect(scheduleOnly.body.presence.dndUntil).toBeNull();
          expect(presence.schedule).toBeUndefined();

          const future = { start: now + 3600, end: now + 7200 };
          presence.schedule = future;
          presence.snoozeUntil = now + 1800;
          const snoozed = yield* call(dnd, json("PUT", { until: null }));
          expect(snoozed.status).toBe(200);
          expect(snoozed.body.presence.dndUntil).toBeNull();
          expect(presence.snoozeUntil).toBeUndefined();
          expect(presence.schedule).toEqual(future);

          const alreadyResumed = yield* call(dnd, json("PUT", { until: null }));
          expect(alreadyResumed.status).toBe(200);
          expect(alreadyResumed.body.presence.dndUntil).toBeNull();
          expect(presence.schedule).toEqual(future);
          presence.schedule = undefined;
        }).pipe(Effect.scoped)
    );

    it.effect("distinguishes a saved snooze from failed read-back", () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const { call, workspaceId, memberId } =
          yield* connectSlack("dir-dnd-readback");
        const now = yield* Clock.currentTimeMillis;
        yield* fake.refuseNext("dnd.info", "missing_scope");
        const response = yield* call(
          `/v1/chat/workspaces/${workspaceId}/me/dnd`,
          json("PUT", { until: new Date(now + 3_600_000).toISOString() })
        );
        expect(response.body.outcome).toBe("delivered");
        const presence = yield* fake.presence(memberId);
        expect(presence.snoozeUntil ?? 0).toBeGreaterThan(now / 1000);
        presence.snoozeUntil = undefined;
      }).pipe(Effect.scoped)
    );

    it.effect(
      "search reads the local index first and falls back to Slack",
      () =>
        Effect.gen(function* () {
          const fake = yield* SlackFake;
          const { call, workspaceId, conversationOf, dm, refresh } =
            yield* connectSlack("dir-search");
          yield* fake.post({
            channel: dm,
            user: SLACK.bob,
            text: "Got a sec for the pairing session?",
          });
          yield* refresh(dm);
          const general = conversationOf(SLACK.general);
          const local = yield* call(
            `/v1/chat/search?workspaceId=${workspaceId}&q=checklist`
          );
          expect(local.status).toBe(200);
          expect({
            provider: local.body.provider,
            hits: local.body.messages.map(
              (hit: {
                readonly source: string;
                readonly message: { readonly conversationId: string };
              }) => [hit.source, hit.message.conversationId]
            ),
          }).toEqual({ provider: "searched", hits: [["local", general]] });
          yield* fake.post({
            channel: SLACK.general,
            user: SLACK.bob,
            text: "Refund for Northwind approved",
          });
          const fallback = yield* call(
            `/v1/chat/search?workspaceId=${workspaceId}&q=northwind`
          );
          expect(fallback.body.provider).toBe("searched");
          expect(
            fallback.body.messages.map(
              (hit: {
                readonly source: string;
                readonly message: {
                  readonly author: { readonly memberId: string };
                };
              }) => [hit.source, hit.message.author.memberId]
            )
          ).toEqual([["provider", SLACK.bob]]);
          expect(fallback.body.counts.messages).toBe(1);
          const people = yield* call(
            `/v1/chat/search?workspaceId=${workspaceId}&q=bob&type=people`
          );
          expect(people.body.provider).toBe("unused");
          expect(names(people.body.people)).toEqual(["Bob Baker"]);
          const channels = yield* call(
            `/v1/chat/search?workspaceId=${workspaceId}&q=announcements&type=channels`
          );
          expect(
            channels.body.channels.map(
              (conversation: { readonly name: string }) => conversation.name
            )
          ).toEqual(["general"]);
          const scoped = yield* call(
            `/v1/chat/search?workspaceId=${workspaceId}&q=pairing&from=${SLACK.bob}&type=dms`
          );
          expect(scoped.status).toBe(200);
          expect(scoped.body.counts.dms).toBe(1);
          expect(scoped.body.messages).toHaveLength(1);
        }).pipe(Effect.scoped)
    );

    it.effect(
      "a Slack search failure reports unavailable and a revoked token asks for a reconnect",
      () =>
        Effect.gen(function* () {
          const fake = yield* SlackFake;
          const { call, workspaceId } = yield* connectSlack("search-failure");
          const searched = (query: string) =>
            Effect.map(
              call(`/v1/chat/search?workspaceId=${workspaceId}&q=${query}`),
              (response) => [response.status, response.body.provider]
            );
          yield* Effect.forEach(
            [1, 2, 3, 4],
            () => fake.failNext("search.messages", 503),
            { discard: true }
          );
          expect(yield* searched("outage")).toEqual([200, "unavailable"]);
          yield* fake.refuseNext("search.messages", "invalid_auth");
          expect(yield* searched("revoked")).toEqual([200, "unavailable"]);
          const db = yield* Database;
          const statuses = yield* Effect.promise(() =>
            db
              .select({ status: chatAccount.status })
              .from(chatAccount)
              .where(eq(chatAccount.workspaceId, workspaceId))
          );
          expect(statuses).toEqual([{ status: "reauth" }]);
        }).pipe(Effect.scoped)
    );
  }
);
