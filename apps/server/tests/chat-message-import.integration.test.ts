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
          ok: [200, { applied: 2, skipped: 1 }],
          repeat: { applied: 2, skipped: 1 },
          stored: ["1700000001.000100", "1700000002.000200"],
        });
      }).pipe(Effect.scoped)
  );
});
