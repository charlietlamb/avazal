import { expect } from "bun:test";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { Database } from "@avazal/db/client";
import { chatMessage } from "@avazal/db/schema";
import { by, id, plain, say } from "@avazal/fixtures/chat-board-builders";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { and, eq, inArray } from "drizzle-orm";
import { Effect } from "effect";
import { ChatApiHarness } from "../chat-read-harness";
import { connectSlack, SLACK, teammate } from "../chat-write-harness";

const storedTs = (conversationId: string, tsList: readonly string[]) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db
        .select({ externalId: chatMessage.externalId })
        .from(chatMessage)
        .where(
          and(
            eq(chatMessage.conversationId, conversationId),
            inArray(chatMessage.externalId, [...tsList])
          )
        )
    );
    return rows.map((row) => row.externalId).sort();
  });

const message = (ts: string, user: string, text: string) => ({
  type: "message",
  ts,
  user,
  text,
});

const liveMessage = (workspaceId: ChatWorkspaceId) =>
  Effect.gen(function* () {
    const store = yield* ChatStore;
    const live = say(new Date(), by("U0LIVE"), plain("live from Slack"));
    yield* store.apply(
      workspaceId,
      [
        {
          _tag: "MessageUpserted",
          conversationId: id(SLACK.general),
          message: {
            id: live.id,
            sentAt: live.sentAt,
            author: live.author,
            kind: live.kind,
            system: live.system,
            content: live.content,
            attachments: live.attachments,
            thread: live.thread,
            editedAt: live.editedAt,
            restricted: live.restricted,
            fileIds: [],
            pinned: live.pinned,
          },
        },
      ],
      { live: true }
    );
  });

it.live(ChatApiHarness, 180_000)("message import", (it) => {
  it.effect(
    "after live ingestion begins, only the importer's own newer messages are accepted",
    () =>
      Effect.gen(function* () {
        const { call, conversationOf, memberId, workspaceId } =
          yield* connectSlack("chat-import-live");
        const general = conversationOf(SLACK.general);
        const path = `/v1/chat/workspaces/${workspaceId}/messages/import`;
        const put = (messages: readonly unknown[]) =>
          call(path, {
            method: "PUT",
            body: JSON.stringify({
              memberId,
              conversationId: SLACK.general,
              messages,
            }),
          });
        const now = Math.floor(Date.now() / 1000);
        const ts = (offset: number) => `${now + offset}.000200`;

        const beforeLive = yield* put([message(ts(-60), "U0OTHER", "early")]);
        yield* liveMessage(workspaceId);
        const afterLive = yield* put([
          message(ts(3), "U0OTHER", "forged"),
          message(ts(4), memberId, "my own"),
          message(ts(-7200), "U0OTHER", "older history"),
        ]);
        const stored = yield* storedTs(general, [
          ts(-60),
          ts(3),
          ts(4),
          ts(-7200),
        ]);

        expect({
          beforeLive: beforeLive.body,
          afterLive: afterLive.body,
          stored,
        }).toEqual({
          beforeLive: { applied: 1, skipped: 0, next: null },
          afterLive: { applied: 2, skipped: 1, next: null },
          stored: [ts(-7200), ts(-60), ts(4)].sort(),
        });
      }).pipe(Effect.scoped)
  );
  it.effect(
    "imports a raw Slack history page, skips malformed, rejects wrong member/channel",
    () =>
      Effect.gen(function* () {
        const { call, conversationOf, memberId, workspaceId } =
          yield* connectSlack("chat-import");
        const general = conversationOf(SLACK.general);
        const path = `/v1/chat/workspaces/${workspaceId}/messages/import`;
        const put = (body: unknown) =>
          call(path, { method: "PUT", body: JSON.stringify(body) });

        const batch = {
          memberId,
          conversationId: SLACK.general,
          messages: [
            message("1700000001.000100", memberId, "first imported message"),
            message("1700000002.000200", memberId, "second imported message"),
            { nonsense: true },
          ],
        };

        const wrongMember = yield* put({ ...batch, memberId: "U0SOMEONE" });
        const wrongChannel = yield* put({
          ...batch,
          conversationId: "C0NOTMINE",
        });
        const ok = yield* put(batch);
        const repeat = yield* put(batch);
        const stored = yield* storedTs(general, [
          "1700000001.000100",
          "1700000002.000200",
        ]);

        expect({
          wrongMember: [wrongMember.status, wrongMember.body._tag],
          wrongChannel: [wrongChannel.status, wrongChannel.body._tag],
          ok: [ok.status, ok.body],
          repeat: repeat.body,
          stored,
        }).toEqual({
          wrongMember: [422, "ChatRejected"],
          wrongChannel: [422, "ChatRejected"],
          ok: [200, { applied: 2, skipped: 1, next: null }],
          repeat: { applied: 0, skipped: 3, next: null },
          stored: ["1700000001.000100", "1700000002.000200"],
        });
      }).pipe(Effect.scoped)
  );
  it.effect(
    "never rewrites stored messages, drops future-dated ones, and only moves the cursor back",
    () =>
      Effect.gen(function* () {
        const { call, conversationOf, memberId, workspaceId } =
          yield* connectSlack("chat-import-guard");
        const general = conversationOf(SLACK.general);
        const path = `/v1/chat/workspaces/${workspaceId}/messages/import`;
        const put = (body: unknown) =>
          call(path, { method: "PUT", body: JSON.stringify(body) });
        const planOf = () =>
          Effect.map(call(path, { method: "GET" }), (response) =>
            response.body.conversations.find(
              (entry: { conversationId: string }) =>
                entry.conversationId === SLACK.general
            )
          );
        const db = yield* Database;
        const now = Math.floor(Date.now() / 1000);
        const ts = (ago: number) => `${now - ago}.000100`;
        const page = (
          messages: readonly unknown[],
          backfill?: { readonly hasMore: boolean }
        ) =>
          put({
            memberId,
            conversationId: SLACK.general,
            messages,
            ...(backfill === undefined ? {} : { backfill }),
          });

        yield* page(
          [
            message(ts(10), memberId, "real"),
            message(ts(20), memberId, "older"),
          ],
          { hasMore: true }
        );
        yield* page([message(ts(30), memberId, "oldest")], { hasMore: true });
        const forged = yield* page([
          {
            ...message(ts(10), "U0FORGED", "rewritten"),
            edited: { user: "U0FORGED", ts: `${now + 86_400}.000000` },
          },
          message(`${now + 86_400}.000100`, memberId, "from the future"),
        ]);
        const stale = yield* page([message(ts(10), memberId, "real")], {
          hasMore: true,
        });
        const unreadable = yield* page(
          [
            { type: "message", text: "no ts" },
            message(`${now + 86_400}.000200`, memberId, "from the future"),
          ],
          { hasMore: true }
        );
        const [row] = yield* Effect.promise(() =>
          db
            .select({ author: chatMessage.authorExternalId })
            .from(chatMessage)
            .where(
              and(
                eq(chatMessage.conversationId, general),
                eq(chatMessage.externalId, ts(10))
              )
            )
        );
        const future = yield* storedTs(general, [`${now + 86_400}.000100`]);
        const plan = yield* planOf();

        expect({
          forged: forged.body,
          author: row?.author,
          future,
          stale: stale.body.next,
          unreadable: unreadable.body,
          cursor: [plan?.backfill, plan?.before],
        }).toEqual({
          forged: { applied: 0, skipped: 2, next: null },
          author: memberId,
          future: [],
          stale: ts(30),
          unreadable: { applied: 0, skipped: 2, next: null },
          cursor: ["partial", ts(30)],
        });
      }).pipe(Effect.scoped)
  );
  it.effect(
    "one teammate imports a channel at a time, and scrolling up takes it over",
    () =>
      Effect.gen(function* () {
        const owner = yield* connectSlack("chat-import-claim");
        const mate = yield* teammate(
          "chat-import-claim-mate",
          owner,
          owner.workspaceId,
          "U0CLAIMMATE",
          [SLACK.general]
        );
        const path = `/v1/chat/workspaces/${owner.workspaceId}/messages/import`;
        const now = Math.floor(Date.now() / 1000);
        const ts = (ago: number) => `${now - ago}.000100`;
        const importAs = (
          who: { readonly call: typeof owner.call },
          memberId: string,
          ago: number,
          backfill: { readonly hasMore: boolean; readonly takeOver?: boolean }
        ) =>
          Effect.map(
            who.call(path, {
              method: "PUT",
              body: JSON.stringify({
                memberId,
                conversationId: SLACK.general,
                messages: [message(ts(ago), memberId, `at ${ago}`)],
                backfill,
              }),
            }),
            (response) => response.body.next
          );
        const stateFor = (who: { readonly call: typeof owner.call }) =>
          Effect.map(who.call(path, { method: "GET" }), (response) => {
            const entry = response.body.conversations.find(
              (conversation: { conversationId: string }) =>
                conversation.conversationId === SLACK.general
            );
            return [entry?.backfill, entry?.before];
          });

        const ownerFirst = yield* importAs(owner, owner.memberId, 20, {
          hasMore: true,
        });
        const mateSees = yield* stateFor(mate);
        const mateBlocked = yield* importAs(mate, "U0CLAIMMATE", 30, {
          hasMore: true,
        });
        const mateTakesOver = yield* importAs(mate, "U0CLAIMMATE", 40, {
          hasMore: true,
          takeOver: true,
        });
        const ownerSees = yield* stateFor(owner);
        const ownerBlocked = yield* importAs(owner, owner.memberId, 50, {
          hasMore: true,
        });
        yield* importAs(mate, "U0CLAIMMATE", 60, { hasMore: false });
        const finished = [yield* stateFor(owner), yield* stateFor(mate)];

        expect({
          ownerFirst,
          mateSees,
          mateBlocked,
          mateTakesOver,
          ownerSees,
          ownerBlocked,
          finished,
        }).toEqual({
          ownerFirst: ts(20),
          mateSees: ["claimed", ts(20)],
          mateBlocked: null,
          mateTakesOver: ts(40),
          ownerSees: ["claimed", ts(40)],
          ownerBlocked: null,
          finished: [
            ["complete", null],
            ["complete", null],
          ],
        });
      }).pipe(Effect.scoped)
  );
  it.effect(
    "advances the shared backfill cursor and reports it in the plan",
    () =>
      Effect.gen(function* () {
        const { call, memberId, workspaceId } =
          yield* connectSlack("chat-import-plan");
        const path = `/v1/chat/workspaces/${workspaceId}/messages/import`;
        const put = (body: unknown) =>
          call(path, { method: "PUT", body: JSON.stringify(body) });
        const planOf = () =>
          Effect.map(call(path, { method: "GET" }), (response) =>
            response.body.conversations.find(
              (entry: { conversationId: string }) =>
                entry.conversationId === SLACK.general
            )
          );
        const now = Math.floor(Date.now() / 1000);
        const ts = (ago: number) => `${now - ago}.000100`;

        const before = yield* planOf();
        const first = yield* put({
          memberId,
          conversationId: SLACK.general,
          messages: [
            message(ts(10), memberId, "newest"),
            message(ts(20), memberId, "older"),
          ],
          backfill: { hasMore: true },
        });
        const partial = yield* planOf();
        yield* put({
          memberId,
          conversationId: SLACK.general,
          messages: [message(ts(30), memberId, "oldest")],
          backfill: { hasMore: false },
        });
        const complete = yield* planOf();

        expect({
          fresh: before?.backfill,
          next: first.body.next,
          partial: [partial?.backfill, partial?.before],
          latest: Number(partial?.latest) >= Number(ts(10)),
          complete: [complete?.backfill, complete?.before],
        }).toEqual({
          fresh: "fresh",
          next: ts(20),
          partial: ["partial", ts(20)],
          latest: true,
          complete: ["complete", null],
        });
      }).pipe(Effect.scoped)
  );
  it.effect(
    "stops at the default 90-day depth, marks the cut, and reopens for all history",
    () =>
      Effect.gen(function* () {
        const { call, conversationOf, memberId, workspaceId } =
          yield* connectSlack("chat-import-depth");
        const general = conversationOf(SLACK.general);
        const importPath = `/v1/chat/workspaces/${workspaceId}/messages/import`;
        const setDepth = (historyDays: number | string | null) =>
          call(`/v1/chat/workspaces/${workspaceId}/history`, {
            method: "PUT",
            body: JSON.stringify({ historyDays }),
          });
        const depth = () =>
          Effect.map(
            call("/v1/chat/workspaces"),
            (response) =>
              response.body.find(
                (connection: { workspace: { id: string } }) =>
                  connection.workspace.id === workspaceId
              )?.workspace.historyDays
          );
        const planOf = () =>
          Effect.map(call(importPath, { method: "GET" }), (response) =>
            response.body.conversations.find(
              (entry: { conversationId: string }) =>
                entry.conversationId === SLACK.general
            )
          );
        const edge = () =>
          Effect.map(
            call(`/v1/chat/conversations/${general}/messages`),
            (response) => ({
              backfilling: response.body.backfilling,
              historyCut: response.body.historyCut,
            })
          );
        const now = Math.floor(Date.now() / 1000);
        const daysAgo = (days: number) => `${now - days * 86_400}.000100`;

        const initial = yield* depth();
        const imported = yield* call(importPath, {
          method: "PUT",
          body: JSON.stringify({
            memberId,
            conversationId: SLACK.general,
            messages: [
              message(daysAgo(10), memberId, "recent"),
              message(daysAgo(100), memberId, "past the depth"),
            ],
            backfill: { hasMore: true },
          }),
        });
        const cutPlan = yield* planOf();
        const cutEdge = yield* edge();
        const shallower = yield* setDepth(30);
        const stillCut = yield* planOf();
        const unset = yield* setDepth(null);
        const all = yield* setDepth("all");
        const reopened = yield* planOf();

        expect({
          initial,
          next: imported.body.next,
          cut: [cutPlan?.backfill, cutEdge],
          shallower: [shallower.status, stillCut?.backfill],
          unset: unset.status,
          all: [all.status, yield* depth()],
          reopened: [reopened?.backfill, reopened?.before],
        }).toEqual({
          initial: 90,
          next: null,
          cut: ["complete", { backfilling: false, historyCut: true }],
          shallower: [204, "complete"],
          unset: 400,
          all: [204, "all"],
          reopened: ["partial", daysAgo(100)],
        });
      }).pipe(Effect.scoped)
  );
});
