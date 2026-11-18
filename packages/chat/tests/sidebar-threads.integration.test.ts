import { expect } from "bun:test";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option } from "effect";
import type { ChatChange } from "../src/domain/changes";
import { ChatReads } from "../src/repositories/chat-reads";
import {
  ChatTestLive,
  conversation,
  joined,
  ME,
  message,
  setUpWorkspace,
  upsert,
  x,
} from "./chat-fixtures";

const GENERAL = x("C0GENERAL");
const QUIET = x("C0QUIET");

const inThread = (rootId: string) => ({
  thread: {
    rootId: x(rootId),
    replyCount: 0,
    replyMemberIds: [],
    latestReplyAt: null,
    broadcast: false,
    locked: false,
  },
});

const mentioning = (target: "me" | "channel"): RichText => ({
  blocks: [
    {
      _tag: "Section",
      inlines: [
        target === "me"
          ? { _tag: "MemberMention", memberId: ME }
          : { _tag: "Broadcast", range: "channel" },
        { _tag: "Text", text: " look" },
      ],
    },
  ],
});

const follow = (
  rootId: string,
  lastReadMessageId: string | null = null
): ChatChange => ({
  _tag: "ThreadStateSet",
  conversationId: GENERAL,
  rootId: x(rootId),
  memberId: ME,
  following: true,
  lastReadMessageId: lastReadMessageId as ExternalId | null,
  source: "provider",
});

it.layer(ChatTestLive)("sidebar badge counts", (it) => {
  it.effect(
    "followed threads count like Slack: mentions each, other unread threads once",
    () =>
      Effect.gen(function* () {
        const setup = yield* setUpWorkspace("sidebar_threads");
        yield* setup.apply([
          conversation(GENERAL),
          joined(GENERAL),
          upsert(message("1000", "root a"), GENERAL),
          upsert(message("1001", "a1", inThread("1000")), GENERAL),
          upsert(message("1002", "a2", inThread("1000")), GENERAL),
          upsert(message("1100", "root b"), GENERAL),
          upsert(message("1101", mentioning("me"), inThread("1100")), GENERAL),
          upsert(message("1102", "b2", inThread("1100")), GENERAL),
          upsert(message("1200", "root c"), GENERAL),
          upsert(message("1201", "c1", inThread("1200")), GENERAL),
          upsert(message("1300", "root d"), GENERAL),
          upsert(message("1301", "d1", inThread("1300")), GENERAL),
          upsert(
            message("1302", "mine", {
              ...inThread("1300"),
              author: { _tag: "Member", memberId: ME },
            }),
            GENERAL
          ),
          follow("1000"),
          follow("1100"),
          follow("1200", "1201"),
          follow("1300"),
        ]);
        const page = Option.getOrThrow(
          yield* (yield* ChatReads).sidebar(setup.owner, setup.workspaceId)
        );
        const general = page.rows.map((row) => row.conversation.id);
        expect(page.threads).toEqual({
          mentions: 1,
          unread: 1,
          withReplies: 2,
          conversations: general,
        });
      })
  );

  it.effect(
    "a muted channel still counts direct mentions but not @channel",
    () =>
      Effect.gen(function* () {
        const setup = yield* setUpWorkspace("sidebar_muted");
        yield* setup.apply([
          conversation(QUIET),
          {
            _tag: "MembershipSet",
            conversationId: QUIET,
            memberId: ME,
            state: "joined",
            muted: true,
            at: new Date(0),
          },
          upsert(message("2000", mentioning("me")), QUIET),
          upsert(message("2001", mentioning("channel")), QUIET),
          upsert(message("2002", "chatter"), QUIET),
        ]);
        const page = Option.getOrThrow(
          yield* (yield* ChatReads).sidebar(setup.owner, setup.workspaceId)
        );
        expect(
          page.rows.find((row) => row.conversation.externalId === QUIET)
        ).toMatchObject({ muted: true, mentions: 1, unread: 3 });
      })
  );
});
