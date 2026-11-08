import { expect } from "bun:test";
import type { ChatChange } from "@avazal/chat/domain/changes";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import {
  id,
  mention,
  paragraph,
  plain,
  t,
  tsOf,
} from "@avazal/fixtures/chat-board-builders";
import { BOARD_ME } from "@avazal/fixtures/chat-boards";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { SystemEvent } from "@avazal/schema/chat/messages/message";
import { it } from "@avazal/testing/effect-test";
import { Clock, Effect } from "effect";
import { ChatApiHarness, signedInWithBoard } from "../chat-read-harness";

const MAYA = id("U0MAYA");
const DAY_MS = 24 * 60 * 60 * 1000;

interface Line {
  readonly at: Date;
  readonly author: ExternalId;
  readonly system: SystemEvent | null;
  readonly text: string;
}

const line = (
  at: Date,
  author: ExternalId,
  text: string,
  system: SystemEvent | null = null
): Line => ({ at, author, system, text });

const channel = (
  externalId: string,
  lines: readonly Line[],
  readAt: Date
): readonly ChatChange[] => {
  const conversationId = id(externalId);
  return [
    {
      _tag: "ConversationUpserted",
      conversation: {
        externalId: conversationId,
        kind: "channel",
        name: externalId.toLowerCase(),
        topic: null,
        purpose: null,
        dmMemberId: null,
        shared: "external",
        archived: false,
        readOnly: false,
        postingRestricted: false,
        threadsRestricted: false,
        tabs: [],
        huddle: null,
      },
    },
    {
      _tag: "ConversationMembersSet",
      conversationId,
      memberIds: [BOARD_ME, MAYA],
    },
    {
      _tag: "MembershipSet",
      conversationId,
      memberId: BOARD_ME,
      state: "joined",
      at: readAt,
    },
    ...lines.map(
      (entry): ChatChange => ({
        _tag: "MessageUpserted",
        conversationId,
        message: {
          id: tsOf(entry.at),
          sentAt: entry.at,
          author: { _tag: "Member", memberId: entry.author },
          kind: entry.system === null ? "message" : "system",
          system: entry.system,
          content:
            entry.system?._tag === "joined"
              ? paragraph(mention(BOARD_ME), t(entry.text))
              : plain(entry.text),
          attachments: [],
          thread: null,
          editedAt: null,
          restricted: null,
          fileIds: [],
        },
      })
    ),
    {
      _tag: "ReadCursorSet",
      conversationId,
      memberId: BOARD_ME,
      messageId: tsOf(readAt),
      at: readAt,
      rewind: true,
    },
  ];
};

interface Row {
  readonly activeAt?: string | null;
  readonly conversation: { readonly name: string | null };
  readonly mentions: number;
  readonly unread: number;
}

it.live(ChatApiHarness, 90_000)("chat sidebar join messages", (it) => {
  it.effect(
    "joins and leaves after the read marker are not unread, mentions or activity",
    () =>
      Effect.gen(function* () {
        const { call, workspaceId } = yield* signedInWithBoard("chat-joins");
        const now = yield* Clock.currentTimeMillis;
        const ago = (days: number) => new Date(now - days * DAY_MS);
        const store = yield* ChatStore;
        yield* store.apply(
          workspaceId,
          channel(
            "C0JOINSONLY",
            [
              line(ago(300), MAYA, "Kickoff notes are in the doc"),
              line(ago(299), BOARD_ME, " has joined", {
                _tag: "joined",
                memberId: BOARD_ME,
                inviterId: MAYA,
              }),
              line(ago(5), id("U0TOM"), " has joined", {
                _tag: "joined",
                memberId: id("U0TOM"),
                inviterId: BOARD_ME,
              }),
              line(ago(2), id("U0SARAH"), " has left", {
                _tag: "left",
                memberId: id("U0SARAH"),
              }),
            ],
            ago(299)
          )
        );
        yield* store.apply(
          workspaceId,
          channel(
            "C0REALUNREAD",
            [
              line(ago(300), MAYA, "Kickoff notes are in the doc"),
              line(ago(3), MAYA, "Can you review the contract?"),
            ],
            ago(300)
          )
        );
        const response = yield* call(
          `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=all`
        );
        expect(response.status).toBe(200);
        const rows: readonly Row[] = response.body.rows;
        const byName = (name: string) =>
          rows.find((row) => row.conversation.name === name);
        const joins = byName("c0joinsonly");
        const real = byName("c0realunread");
        expect([joins?.unread, joins?.mentions]).toEqual([0, 0]);
        expect([real?.unread, real?.mentions]).toEqual([1, 0]);
        expect(joins?.activeAt).toBe(ago(299).toISOString());
        expect(real?.activeAt).toBe(ago(3).toISOString());
      }).pipe(Effect.scoped)
  );
});
