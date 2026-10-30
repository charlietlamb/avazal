import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatMessage } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { and, eq, inArray } from "drizzle-orm";
import { Effect } from "effect";
import { ChatApiHarness } from "./chat-read-harness";
import { connectSlack, SLACK } from "./chat-write-harness";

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

it.live(ChatApiHarness, 180_000)("message import", (it) => {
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
          repeat: { applied: 2, skipped: 1, next: null },
          stored: ["1700000001.000100", "1700000002.000200"],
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
});
