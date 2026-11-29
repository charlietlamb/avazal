import type { ChatChange } from "@avazal/chat/domain/changes";
import { ChatStore, ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import { CryptoLive } from "@avazal/crypto/layers";
import { Database, DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { chatAccount, user } from "@avazal/db/schema";
import {
  id,
  mention,
  paragraph,
  plain,
  t,
  tsOf,
} from "@avazal/fixtures/chat-board-builders";
import { BOARD_ME } from "@avazal/fixtures/chat-boards";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { BunRuntime } from "@effect/platform-bun";
import { eq } from "drizzle-orm";
import { Console, Effect, Layer } from "effect";
import { TEST_OWNER } from "../../src/dev/seed/people";

const MEMBERS = 2300;
const CHANNELS = 1000;
const JOINED = 700;
const MESSAGES_PER_CHANNEL = 30;
const CHUNK = 4000;
const SPACING_MS = 90_000;

let seed = 42;
const random = () => {
  seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
  return seed / 2_147_483_648;
};

const memberId = (index: number) => id(`U0SC${String(index).padStart(5, "0")}`);

const memberChanges = (): ChatChange[] =>
  Array.from({ length: MEMBERS }, (_, index) => ({
    _tag: "MemberUpserted",
    member: {
      externalId: memberId(index),
      orgExternalId: null,
      kind: "person",
      name: `scale.person${index}`,
      displayName: `Scale Person ${index}`,
      title: index % 3 === 0 ? "Engineer" : "Account manager",
      email: `scale${index}@example.com`,
      avatarUrl: `https://avatars.example.com/${index}.png`,
      avatarImages: [
        { width: 32, url: `https://avatars.example.com/${index}-32.png` },
        { width: 72, url: `https://avatars.example.com/${index}-72.png` },
        { width: 192, url: `https://avatars.example.com/${index}-192.png` },
      ],
      timeZone: "Europe/London",
      pronouns: null,
      fields: [],
      status: null,
      deleted: false,
      guest: false,
      admin: false,
    },
  })) as ChatChange[];

const channelChanges = (number: number, now: number): ChatChange[] => {
  const conversationId = id(`C0SCALE${String(number).padStart(4, "0")}`);
  const size =
    number % 100 === 0 ? 368 : 3 + Math.floor(random() * random() * 60);
  const members = new Set<ExternalId>([BOARD_ME]);
  while (members.size < size) {
    members.add(memberId(Math.floor(random() * MEMBERS)));
  }
  const memberIds = [...members];
  const start = now - MESSAGES_PER_CHANNEL * SPACING_MS - number * 60_000;
  const messages = Array.from(
    { length: MESSAGES_PER_CHANNEL },
    (_, index): ChatChange => {
      const sentAt = new Date(start + index * SPACING_MS);
      const author = memberIds[1 + (index % (memberIds.length - 1))] ?? BOARD_ME;
      const rootIndex = index - (index % 10);
      const inThread = index % 10 > 0 && index % 10 <= 2;
      return {
        _tag: "MessageUpserted",
        conversationId,
        message: {
          id: tsOf(sentAt),
          sentAt,
          author: { _tag: "Member", memberId: author },
          kind: "message",
          system: null,
          content:
            index % 25 === 0
              ? paragraph(mention(BOARD_ME), t(` scale message ${index}`))
              : plain(
                  `Scale message ${index} in channel ${number} about the rollout, the pricing review and the customer escalation`
                ),
          attachments: [],
          thread: inThread
            ? {
                rootId: tsOf(new Date(start + rootIndex * SPACING_MS)),
                replyCount: 0,
                replyMemberIds: [],
                latestReplyAt: null,
                broadcast: false,
                locked: false,
              }
            : null,
          editedAt: null,
          restricted: null,
          fileIds: [],
        },
      };
    }
  );
  const joined = number < JOINED;
  const lastRead = messages[MESSAGES_PER_CHANNEL - 1 - (number % 7)];
  return [
    {
      _tag: "ConversationUpserted",
      conversation: {
        externalId: conversationId,
        kind: "channel",
        name: `scale-${number}`,
        topic: number % 4 === 0 ? `Topic for scale ${number}` : null,
        purpose: "Scale fixture",
        dmMemberId: null,
        shared: "none",
        archived: false,
        readOnly: false,
        postingRestricted: false,
        threadsRestricted: false,
        tabs: [],
        huddle: null,
      },
    },
    { _tag: "ConversationMembersSet", conversationId, memberIds },
    ...(joined
      ? [
          {
            _tag: "MembershipSet" as const,
            conversationId,
            memberId: BOARD_ME,
            state: "joined" as const,
            at: new Date(start),
          },
        ]
      : []),
    ...messages,
    ...(joined && lastRead?._tag === "MessageUpserted"
      ? [
          {
            _tag: "ReadCursorSet" as const,
            conversationId,
            memberId: BOARD_ME,
            messageId: lastRead.message.id,
            at: lastRead.message.sentAt,
            rewind: true,
          },
          ...[0, 10, 20].map(
            (rootIndex): ChatChange => ({
              _tag: "ThreadStateSet",
              conversationId,
              rootId: tsOf(new Date(start + rootIndex * SPACING_MS)),
              memberId: BOARD_ME,
              following: true,
              lastRead: null,
              rewind: false,
              source: "provider",
            })
          ),
        ]
      : []),
  ];
};

const program = Effect.gen(function* () {
  const db = yield* Database;
  const store = yield* ChatStore;
  const [account] = yield* Effect.promise(() =>
    db
      .select({ workspaceId: chatAccount.workspaceId })
      .from(chatAccount)
      .innerJoin(user, eq(user.id, chatAccount.userId))
      .where(eq(user.email, TEST_OWNER.email))
      .limit(1)
  );
  if (account === undefined) {
    return yield* Effect.dieMessage("seed chat first");
  }
  const workspaceId = account.workspaceId as ChatWorkspaceId;
  const now = Date.now();
  const applyAll = (changes: readonly ChatChange[]) =>
    Effect.gen(function* () {
      for (let start = 0; start < changes.length; start += CHUNK) {
        yield* store.apply(workspaceId, changes.slice(start, start + CHUNK));
      }
    });
  yield* applyAll(memberChanges());
  for (let number = 0; number < CHANNELS; number += 50) {
    yield* applyAll(
      Array.from({ length: 50 }, (_, offset) =>
        channelChanges(number + offset, now)
      ).flat()
    );
  }
  yield* Console.log(`scaled workspace ${workspaceId}`);
});

BunRuntime.runMain(
  program.pipe(
    Effect.provide(
      ChatStoreLive.pipe(
        Layer.provideMerge(CryptoLive),
        Layer.provideMerge(DatabaseLive),
        Layer.provideMerge(DatabaseConfigLive)
      )
    )
  )
);
