import { expect } from "bun:test";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option, TestClock } from "effect";
import type { ChatChangeOf } from "../src/domain/changes";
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
  lastReadId: string | null = null,
  source: "provider" | "avazal" = "provider"
): ChatChangeOf<"ThreadStateSet"> => ({
  _tag: "ThreadStateSet",
  conversationId: GENERAL,
  rootId: x(rootId),
  memberId: ME,
  following: true,
  lastRead:
    lastReadId === null
      ? null
      : { messageId: x(lastReadId), at: new Date(Number(lastReadId) * 1000) },
  rewind: false,
  source,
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
    "the threads page lists only unread followed threads, however far down they are",
    () =>
      Effect.gen(function* () {
        const setup = yield* setUpWorkspace("threads_unread_paging");
        const roots = Array.from(
          { length: 40 },
          (_, index) => 3000 + index * 10
        );
        yield* setup.apply([
          conversation(GENERAL),
          joined(GENERAL),
          ...roots.flatMap((root, index) => [
            upsert(message(`${root}`, `root ${index}`), GENERAL),
            upsert(
              message(`${root + 1}`, `reply ${index}`, inThread(`${root}`)),
              GENERAL
            ),
            upsert(
              message(`${root + 2}`, `again ${index}`, inThread(`${root}`)),
              GENERAL
            ),
            follow(`${root}`, index < 2 ? `${root + 1}` : `${root + 2}`),
          ]),
        ]);
        const reads = yield* ChatReads;
        const page = Option.getOrThrow(
          yield* reads.threads(setup.owner, setup.workspaceId, 30)
        );
        expect(
          page.threads.map((thread) => [thread.root.id, thread.newReplies])
        ).toEqual([
          [x("3010"), 1],
          [x("3000"), 1],
        ]);
        expect(page.hasMore).toBe(false);
        const sidebar = Option.getOrThrow(
          yield* reads.sidebar(setup.owner, setup.workspaceId)
        );
        expect(sidebar.threads.withReplies).toBe(page.threads.length);
      })
  );

  it.effect(
    "replies imported from before the account connected are not new, later ones are",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(5000 * 1000);
        const setup = yield* setUpWorkspace("threads_onboarding");
        const mine = { author: { _tag: "Member" as const, memberId: ME } };
        yield* setup.apply([
          conversation(GENERAL),
          joined(GENERAL),
          upsert(message("4000", "my old thread", mine), GENERAL),
          upsert(message("4001", "handled", inThread("4000")), GENERAL),
          upsert(message("4002", "also handled", inThread("4000")), GENERAL),
          upsert(message("4100", "another of mine", mine), GENERAL),
          upsert(message("4101", "handled", inThread("4100")), GENERAL),
          upsert(
            message("6000", "arrived after connecting", inThread("4100")),
            GENERAL
          ),
        ]);
        const reads = yield* ChatReads;
        const sidebar = Option.getOrThrow(
          yield* reads.sidebar(setup.owner, setup.workspaceId)
        );
        expect(sidebar.threads).toMatchObject({ unread: 1, withReplies: 1 });
        const page = Option.getOrThrow(
          yield* reads.threads(setup.owner, setup.workspaceId, 30)
        );
        expect(
          page.threads.map((thread) => [thread.root.id, thread.newReplies])
        ).toEqual([[x("4100"), 1]]);
      })
  );

  it.effect(
    "old replies stay read in private channels, group DMs and app threads too",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(5000 * 1000);
        const setup = yield* setUpWorkspace("threads_onboarding_kinds");
        const PRIVATE = x("G0PRIVATE");
        const GROUP = x("C0MPIM");
        const BOT_DM = x("D0BOT");
        const mine = { author: { _tag: "Member" as const, memberId: ME } };
        const app = {
          author: {
            _tag: "App" as const,
            appId: x("A0BOT"),
            name: "Bot",
            iconUrl: null,
            iconEmoji: null,
            memberId: x("U0BOT"),
          },
        };
        const replyIn = (rootId: string, extra = {}) => ({
          ...inThread(rootId),
          ...extra,
        });
        yield* setup.apply([
          conversation(PRIVATE, { kind: "private" }),
          conversation(GROUP, { kind: "group", name: null }),
          conversation(BOT_DM, {
            kind: "dm",
            name: null,
            dmMemberId: x("U0BOT"),
          }),
          joined(PRIVATE),
          joined(GROUP),
          joined(BOT_DM),
          upsert(message("4000", "private root", mine), PRIVATE),
          upsert(message("4001", mentioning("me"), replyIn("4000")), PRIVATE),
          upsert(message("4100", "group root", mine), GROUP),
          upsert(message("4101", "handled", replyIn("4100")), GROUP),
          upsert(message("4200", mentioning("me"), app), BOT_DM),
          upsert(
            message("4201", "app follow-up", replyIn("4200", app)),
            BOT_DM
          ),
          conversation(GENERAL),
          joined(GENERAL),
          upsert(message("4300", "my app thread", mine), GENERAL),
          upsert(
            message("4301", "build passed", replyIn("4300", app)),
            GENERAL
          ),
          upsert(message("6000", "new in private", replyIn("4000")), PRIVATE),
          upsert(message("6001", "new from app", replyIn("4200", app)), BOT_DM),
        ]);
        const reads = yield* ChatReads;
        const page = Option.getOrThrow(
          yield* reads.threads(setup.owner, setup.workspaceId, 30)
        );
        expect(
          page.threads.map((thread) => [thread.root.id, thread.newReplies])
        ).toEqual([
          [x("4200"), 1],
          [x("4000"), 1],
        ]);
        const sidebar = Option.getOrThrow(
          yield* reads.sidebar(setup.owner, setup.workspaceId)
        );
        expect(sidebar.threads).toMatchObject({ mentions: 0, withReplies: 2 });
      })
  );

  it.effect("a stale Slack snapshot does not undo a newer thread read", () =>
    Effect.gen(function* () {
      const setup = yield* setUpWorkspace("threads_stale_snapshot");
      yield* setup.apply([
        conversation(GENERAL),
        joined(GENERAL),
        upsert(message("7000", "old root"), GENERAL),
        upsert(message("7001", "first", inThread("7000")), GENERAL),
        upsert(message("7002", "second", inThread("7000")), GENERAL),
        follow("7000", "7001"),
      ]);
      yield* setup.apply([follow("7000", "7002", "avazal")]);
      yield* setup.apply([follow("7000", "7001")]);
      const reads = yield* ChatReads;
      const stale = Option.getOrThrow(
        yield* reads.threads(setup.owner, setup.workspaceId, 30)
      );
      yield* setup.apply([
        { ...follow("7000", "7001", "avazal"), rewind: true },
      ]);
      const rewound = Option.getOrThrow(
        yield* reads.threads(setup.owner, setup.workspaceId, 30)
      );
      expect([
        stale.threads,
        rewound.threads.map((thread) => thread.newReplies),
      ]).toEqual([[], [1]]);
    })
  );

  it.effect("a read up to a message that was never stored still counts", () =>
    Effect.gen(function* () {
      const setup = yield* setUpWorkspace("threads_missing_read");
      yield* setup.apply([
        conversation(GENERAL),
        joined(GENERAL),
        upsert(message("8000", "old root"), GENERAL),
        upsert(message("8001", "first", inThread("8000")), GENERAL),
        upsert(message("8002", "second", inThread("8000")), GENERAL),
        follow("8000", "8003"),
      ]);
      const page = Option.getOrThrow(
        yield* (yield* ChatReads).threads(setup.owner, setup.workspaceId, 30)
      );
      expect(page.threads).toEqual([]);
    })
  );

  it.effect(
    "a muted channel still counts direct mentions but not @channel",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(1000 * 1000);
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
