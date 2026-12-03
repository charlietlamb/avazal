import { expect } from "bun:test";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatMembership,
  chatWorkspace,
  member,
} from "@avazal/db/schema";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import {
  isRetraction,
  type Notice,
  type NoticeRetracted,
} from "@avazal/schema/chat/notices/notice";
import { noticeSettingsWith } from "@avazal/schema/chat/notices/notice-settings";
import { it } from "@avazal/testing/effect-test";
import { seedOrganization } from "@avazal/testing/fixtures";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  Chunk,
  Clock,
  Effect,
  Fiber,
  Layer,
  Option,
  Ref,
  type Scope,
  Stream,
} from "effect";
import type { ChatChange } from "../src/domain/changes";
import {
  decodeNoticeCursor,
  encodeNoticeCursor,
} from "../src/domain/notices/notice-cursor";
import { SlackClientPresence } from "../src/ports/slack-client-presence";
import { ChatEvents, ChatEventsLive } from "../src/repositories/chat-events";
import { ChatPreferencesStore } from "../src/repositories/chat-preferences";
import { NoticeReadsLive } from "../src/repositories/notices/notice-reads";
import { replaceTaskRows } from "../src/repositories/tasks/task-rows";
import { ChatHintsLive } from "../src/services/chat-hints";
import {
  type NoticeEnvelope,
  type NoticeFrame,
  RESUME_LIMIT,
} from "../src/services/notice-steps";
import { Notices, NoticesLive } from "../src/services/notices";
import { ReminderChangesLive } from "../src/services/reminder-changes";
import {
  ChatTestLive,
  connectWorkspace,
  conversation,
  joined,
  MAYA,
  ME,
  message,
  setUpWorkspace,
  upsert,
  x,
} from "./chat-fixtures";

const slackOpen = Ref.unsafeMake(false);

const listedAfter = Ref.unsafeMake<readonly number[]>([]);

const RecordedChatEvents = Layer.effect(
  ChatEvents,
  Effect.map(ChatEvents, (events) =>
    ChatEvents.of({
      ...events,
      list: (session, workspaceId, after) =>
        Effect.zipRight(
          Ref.update(listedAfter, (all) => [...all, after]),
          events.list(session, workspaceId, after)
        ),
    })
  )
).pipe(Layer.provide(ChatEventsLive));

const eventHead = (workspaceId: ChatWorkspaceId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ head: chatWorkspace.eventSeq })
        .from(chatWorkspace)
        .where(eq(chatWorkspace.id, workspaceId))
    )
  ).pipe(Effect.map(([row]) => row?.head ?? 0));

const Harness = NoticesLive.pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      RecordedChatEvents,
      ChatHintsLive,
      NoticeReadsLive,
      Layer.succeed(SlackClientPresence, {
        isOpen: () => Ref.get(slackOpen),
      })
    )
  ),
  Layer.provideMerge(Layer.merge(ChatTestLive, ReminderChangesLive))
);

const DM = x("D0MAYA");
const LIST = x("F0LAUNCH");
const GENERAL = x("C0GENERAL");
const QUIET = x("C0QUIET");
const QUIET_WINDOW = "1500 millis";

const maya: ChatChange = {
  _tag: "MemberUpserted",
  member: {
    externalId: MAYA,
    orgExternalId: null,
    kind: "person",
    name: "Maya Chen",
    displayName: null,
    title: null,
    email: null,
    avatarUrl: null,
    avatarImages: [],
    timeZone: null,
    pronouns: null,
    fields: [],
    status: null,
    deleted: false,
    guest: false,
    admin: false,
  },
};

let sequence = 0;

const fresh = (text: string, extra: Parameters<typeof message>[2] = {}) =>
  Effect.map(Clock.currentTimeMillis, (now) => {
    sequence += 1;
    return message(
      `${Math.floor(now / 1000)}.${String(sequence).padStart(6, "0")}`,
      text,
      {
        sentAt: new Date(now + 1000),
        ...extra,
      }
    );
  });

const workspace = (slug: string, connect = setUpWorkspace(slug)) =>
  Effect.gen(function* () {
    const setup = yield* connect;
    yield* setup.apply([
      maya,
      conversation(DM, { kind: "dm", dmMemberId: MAYA }),
      joined(DM),
      conversation(GENERAL),
      joined(GENERAL),
      conversation(QUIET),
      {
        _tag: "MembershipSet",
        conversationId: QUIET,
        memberId: ME,
        state: "joined",
        muted: true,
        at: new Date(0),
      },
    ]);
    return setup;
  });

const collectFrames = <A>(
  stream: Stream.Stream<A>,
  count: number
): Effect.Effect<Fiber.RuntimeFiber<readonly A[]>, never, Scope.Scope> =>
  Effect.forkScoped(
    stream.pipe(
      Stream.take(count),
      Stream.runCollect,
      Effect.map(Chunk.toReadonlyArray)
    )
  );

const isEnvelope = (
  frame: NoticeFrame
): frame is NoticeEnvelope<Notice | NoticeRetracted> => "notice" in frame;

const isNotice = (frame: NoticeFrame): frame is NoticeEnvelope =>
  isEnvelope(frame) && !isRetraction(frame.notice);

const collect = (stream: Stream.Stream<NoticeFrame>, count: number) =>
  collectFrames(Stream.filter(stream, isNotice), count);

const plain = (value: string): RichText => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: value }] }],
});

const mentioning = (value: string): RichText => ({
  blocks: [
    {
      _tag: "Section",
      inlines: [
        { _tag: "MemberMention", memberId: ME },
        { _tag: "Text", text: ` ${value}` },
      ],
    },
  ],
});

const inThread = (rootId: ExternalId) => ({
  thread: {
    rootId,
    replyCount: 0,
    replyMemberIds: [],
    latestReplyAt: null,
    broadcast: false,
    locked: false,
  },
});

const notices = (envelopes: readonly NoticeEnvelope[]): readonly Notice[] =>
  envelopes.map((envelope) => envelope.notice);

const nothingWithin = (stream: Stream.Stream<NoticeFrame>) =>
  Effect.gen(function* () {
    const fiber = yield* collect(stream, 1);
    yield* Effect.sleep(QUIET_WINDOW);
    return Option.isNone(yield* Fiber.poll(fiber));
  });

type Owner = Effect.Effect.Success<ReturnType<typeof seedOrganization>>;

const silentDuring = <E, R>(owner: Owner, act: Effect.Effect<unknown, E, R>) =>
  Effect.scoped(
    Effect.gen(function* () {
      const stream = yield* (yield* Notices).stream(owner, Option.none());
      const pending = yield* Effect.fork(nothingWithin(stream));
      yield* Effect.sleep("200 millis");
      yield* act;
      return yield* Fiber.join(pending);
    })
  );

const setImport = (
  workspaceId: ChatWorkspaceId,
  imported: readonly ExternalId[]
) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      await db
        .update(chatWorkspace)
        .set({ importMode: "selected" })
        .where(eq(chatWorkspace.id, workspaceId));
      await db
        .update(chatConversation)
        .set({ importEnabled: true })
        .where(
          and(
            eq(chatConversation.workspaceId, workspaceId),
            inArray(chatConversation.externalId, imported)
          )
        );
    })
  );

const previewOnly = (workspaceId: ChatWorkspaceId, externalId: ExternalId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .update(chatMembership)
        .set({ preview: true })
        .where(
          inArray(
            chatMembership.conversationId,
            db
              .select({ id: chatConversation.id })
              .from(chatConversation)
              .where(
                and(
                  eq(chatConversation.workspaceId, workspaceId),
                  eq(chatConversation.externalId, externalId)
                )
              )
          )
        )
    )
  );

const removeFromOrg = (owner: Owner) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .delete(member)
        .where(
          and(
            eq(member.userId, owner.userId),
            eq(member.organizationId, owner.organizationId)
          )
        )
    )
  );

const revokeAccounts = (owner: Owner) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .update(chatAccount)
        .set({ status: "revoked" })
        .where(
          and(
            eq(chatAccount.userId, owner.userId),
            eq(chatAccount.organizationId, owner.organizationId)
          )
        )
    )
  );

it.live(Harness, 60_000)("Notices", (it) => {
  it.effect("a DM from someone else notifies with who, what and where", () =>
    Effect.gen(function* () {
      const setup = yield* workspace("notices_dm");
      const stream = yield* (yield* Notices).stream(setup.owner, Option.none());
      const received = yield* collect(stream, 1);
      yield* Effect.sleep("200 millis");
      yield* setup.apply([upsert(yield* fresh("lunch?"), DM)]);
      const [notice] = notices(yield* Fiber.join(received));
      expect(notice).toMatchObject({
        reason: "dm",
        title: "Maya Chen",
        body: "lunch?",
        delivery: "native",
      });
      expect(notice?.path).toContain(`workspace=${setup.workspaceId}`);
    }).pipe(Effect.scoped)
  );

  for (const [how, depart] of [
    ["removed from the org", removeFromOrg],
    ["whose chat account is revoked", revokeAccounts],
  ] as const) {
    it.effect(`a member ${how} mid-stream gets no further notices`, () =>
      Effect.gen(function* () {
        const setup = yield* workspace(`notices_depart_${depart.name}`);
        const stream = yield* (yield* Notices).stream(
          setup.owner,
          Option.none()
        );
        yield* Effect.sleep("200 millis");
        yield* depart(setup.owner);
        yield* setup.apply([upsert(yield* fresh("still there?"), DM)]);
        expect(yield* nothingWithin(stream)).toBe(true);
      }).pipe(Effect.scoped)
    );
  }

  it.effect(
    "a workspace connected after the stream opened still notifies",
    () =>
      Effect.gen(function* () {
        const owner = yield* seedOrganization("notices_late");
        const stream = yield* (yield* Notices).stream(owner, Option.none());
        const received = yield* collect(stream, 1);
        yield* Effect.sleep("200 millis");
        const setup = yield* workspace(
          "notices_late",
          connectWorkspace(owner, "notices_late")
        );
        yield* setup.apply([upsert(yield* fresh("first ping"), DM)]);
        const [notice] = notices(yield* Fiber.join(received));
        expect(notice).toMatchObject({ reason: "dm", body: "first ping" });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "with selected imports, only imported conversations I have joined notify",
    () =>
      Effect.gen(function* () {
        const setup = yield* workspace("notices_selected");
        const peek = x("C0PEEK");
        yield* setup.apply([conversation(peek), joined(peek)]);
        yield* setImport(setup.workspaceId, [GENERAL, peek]);
        yield* previewOnly(setup.workspaceId, peek);
        const prefs = yield* ChatPreferencesStore;
        yield* prefs.set(setup.owner, { notifyAbout: "all" });
        const stream = yield* (yield* Notices).stream(
          setup.owner,
          Option.none()
        );
        const received = yield* collect(stream, 1);
        yield* Effect.sleep("200 millis");
        yield* setup.apply([
          upsert(yield* fresh("not imported"), DM),
          upsert(yield* fresh("only previewed"), peek),
          upsert(yield* fresh("imported"), GENERAL),
        ]);
        expect(
          notices(yield* Fiber.join(received)).map((notice) => notice.body)
        ).toEqual(["imported"]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "history that arrives late never notifies, after a resume or in a newly connected workspace",
    () =>
      Effect.gen(function* () {
        const setup = yield* workspace("notices_backlog");
        const head = yield* eventHead(setup.workspaceId);
        const resumed = encodeNoticeCursor({
          since: 0,
          remindersAt: 0,
          seqs: { [setup.workspaceId]: head },
        });
        const stream = yield* (yield* Notices).stream(
          setup.owner,
          decodeNoticeCursor(resumed)
        );
        const received = yield* collect(stream, 1);
        yield* Effect.sleep("200 millis");
        const backlog = (text: string) =>
          Effect.flatMap(Clock.currentTimeMillis, (now) =>
            fresh(text, { sentAt: new Date(now - 5 * 60_000) })
          );
        yield* setup.apply([upsert(yield* backlog("caught up"), DM)]);
        const later = yield* workspace(
          "notices_backlog_b",
          connectWorkspace(setup.owner, "notices_backlog_b")
        );
        yield* later.apply([upsert(yield* backlog("imported history"), DM)]);
        yield* Effect.sleep("200 millis");
        yield* setup.apply([upsert(yield* fresh("live"), DM)]);
        expect(
          notices(yield* Fiber.join(received)).map((notice) => notice.body)
        ).toEqual(["live"]);
      }).pipe(Effect.scoped)
  );

  it.effect("each notice reaches only one of my open clients", () =>
    Effect.gen(function* () {
      const setup = yield* workspace("notices_devices");
      const service = yield* Notices;
      const clients = [
        yield* collect(yield* service.stream(setup.owner, Option.none()), 1),
        yield* collect(yield* service.stream(setup.owner, Option.none()), 1),
      ];
      yield* Effect.sleep("200 millis");
      yield* setup.apply([upsert(yield* fresh("once"), DM)]);
      yield* Effect.sleep(QUIET_WINDOW);
      const polled = yield* Effect.forEach(clients, Fiber.poll);
      expect(polled.filter(Option.isSome)).toHaveLength(1);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "deleting a message I was notified about, or editing out my mention, retracts its notice once",
    () =>
      Effect.gen(function* () {
        const setup = yield* workspace("notices_retract");
        yield* setup.apply([
          {
            ...maya,
            member: { ...maya.member, externalId: ME, name: "Charlie Lamb" },
          },
        ]);
        const stream = yield* (yield* Notices).stream(
          setup.owner,
          Option.none()
        );
        const seen = yield* Ref.make<readonly (Notice | NoticeRetracted)[]>([]);
        yield* Effect.forkScoped(
          Stream.runForEach(Stream.filter(stream, isEnvelope), ({ notice }) =>
            Ref.update(seen, (all) => [...all, notice])
          )
        );
        yield* Effect.sleep("200 millis");
        const sent = yield* fresh("oops, wrong chat");
        yield* setup.apply([upsert(sent, DM)]);
        yield* Effect.sleep("200 millis");
        const deleted = (at: number): ChatChange => ({
          _tag: "MessageDeleted",
          conversationId: DM,
          messageId: sent.id,
          deletedAt: new Date(sent.sentAt.getTime() + at),
        });
        yield* setup.apply([deleted(1000)]);
        yield* Effect.sleep("200 millis");
        yield* setup.apply([deleted(500)]);
        const pinged = yield* fresh("unused");
        const edit = (content: RichText, at: number) =>
          setup.apply([
            upsert(
              {
                ...pinged,
                content,
                editedAt: new Date(pinged.sentAt.getTime() + at),
              },
              GENERAL
            ),
          ]);
        yield* setup.apply([
          upsert({ ...pinged, content: mentioning("can you look?") }, GENERAL),
        ]);
        yield* Effect.sleep("200 millis");
        yield* edit(mentioning("can you look now?"), 1000);
        yield* Effect.sleep("200 millis");
        yield* edit(plain("never mind"), 2000);
        yield* Effect.sleep("200 millis");
        yield* edit(plain("never mind!"), 3000);
        yield* Effect.sleep(QUIET_WINDOW);
        const [dm, dmGone, mention, mentionGone, ...rest] =
          yield* Ref.get(seen);
        expect(dm).toMatchObject({ body: "oops, wrong chat" });
        expect(dmGone).toEqual({ _tag: "NoticeRetracted", id: dm?.id ?? "" });
        expect(mention).toMatchObject({ reason: "mention" });
        expect(mentionGone).toEqual({
          _tag: "NoticeRetracted",
          id: mention?.id ?? "",
        });
        expect(rest).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect("my own messages, muted chatter and edits never notify", () =>
    Effect.gen(function* () {
      const setup = yield* workspace("notices_quiet");
      const prefs = yield* ChatPreferencesStore;
      yield* prefs.set(setup.owner, { notifyAbout: "all" });
      const stream = yield* (yield* Notices).stream(setup.owner, Option.none());
      const received = yield* collect(stream, 2);
      yield* Effect.sleep("200 millis");
      const first = yield* fresh("standup in 5");
      yield* setup.apply([
        upsert(
          yield* fresh("mine", { author: { _tag: "Member", memberId: ME } }),
          DM
        ),
        upsert(yield* fresh("muted chatter"), QUIET),
        upsert(first, GENERAL),
      ]);
      yield* setup.apply([
        upsert(
          { ...first, editedAt: new Date(), content: first.content },
          GENERAL
        ),
      ]);
      yield* setup.apply([upsert(yield* fresh("second"), GENERAL)]);
      expect(
        notices(yield* Fiber.join(received)).map((notice) => notice.body)
      ).toEqual(["standup in 5", "second"]);
    }).pipe(Effect.scoped)
  );

  it.effect("several messages arrive in the order they were sent", () =>
    Effect.gen(function* () {
      const setup = yield* workspace("notices_order");
      const stream = yield* (yield* Notices).stream(setup.owner, Option.none());
      const received = yield* collect(stream, 3);
      yield* Effect.sleep("200 millis");
      const batch = [
        yield* fresh("one"),
        yield* fresh("two"),
        yield* fresh("three"),
      ];
      yield* setup.apply(batch.map((item) => upsert(item, DM)));
      expect(
        notices(yield* Fiber.join(received)).map((notice) => notice.body)
      ).toEqual(["one", "two", "three"]);
    }).pipe(Effect.scoped)
  );

  it.effect("do not disturb holds notifications until it ends", () =>
    Effect.gen(function* () {
      const setup = yield* workspace("notices_dnd");
      const now = yield* Clock.currentTimeMillis;
      yield* setup.apply([
        {
          _tag: "PresenceSeen",
          memberId: ME,
          dndUntil: new Date(now + 60_000),
          at: new Date(now),
        },
      ]);
      const service = yield* Notices;
      expect(
        yield* silentDuring(
          setup.owner,
          Effect.flatMap(fresh("while paused"), (paused) =>
            setup.apply([upsert(paused, DM)])
          )
        )
      ).toBe(true);
      yield* setup.apply([
        {
          _tag: "PresenceSeen",
          memberId: ME,
          dndUntil: null,
          at: new Date(now + 1),
        },
      ]);
      const live = yield* service.stream(setup.owner, Option.none());
      const received = yield* collect(live, 1);
      yield* Effect.sleep("200 millis");
      yield* setup.apply([upsert(yield* fresh("after"), DM)]);
      expect(
        notices(yield* Fiber.join(received)).map((notice) => notice.body)
      ).toEqual(["after"]);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "replies notify in threads I started or joined, unless I unfollowed",
    () =>
      Effect.gen(function* () {
        const setup = yield* workspace("notices_threads");
        const stream = yield* (yield* Notices).stream(
          setup.owner,
          Option.none()
        );
        const received = yield* collect(stream, 2);
        yield* Effect.sleep("200 millis");
        const mine = { author: { _tag: "Member", memberId: ME } } as const;
        const started = yield* fresh("my question", mine);
        const joined = yield* fresh("maya question");
        const unfollowed = yield* fresh("old question", mine);
        yield* setup.apply([
          upsert(started, GENERAL),
          upsert(joined, GENERAL),
          upsert(unfollowed, GENERAL),
          upsert(
            yield* fresh("my answer", { ...mine, ...inThread(joined.id) }),
            GENERAL
          ),
          {
            _tag: "ThreadStateSet",
            conversationId: GENERAL,
            rootId: unfollowed.id,
            memberId: ME,
            following: false,
            lastRead: null,
            rewind: false,
            source: "provider",
          },
        ]);
        yield* setup.apply([
          upsert(yield* fresh("ignored", inThread(unfollowed.id)), GENERAL),
          upsert(yield* fresh("first reply", inThread(started.id)), GENERAL),
          upsert(yield* fresh("joined reply", inThread(joined.id)), GENERAL),
        ]);
        const shown = notices(yield* Fiber.join(received));
        expect(shown.map((notice) => notice.body)).toEqual([
          "first reply",
          "joined reply",
        ]);
        expect(shown[0]).toMatchObject({
          reason: "reply",
          title: "Maya Chen replied in #c0general",
        });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a list comment names who commented and what, not its placeholder root",
    () =>
      Effect.gen(function* () {
        const setup = yield* workspace("notices_comments");
        const prefs = yield* ChatPreferencesStore;
        yield* prefs.set(setup.owner, { notifyAbout: "all" });
        const stream = yield* (yield* Notices).stream(
          setup.owner,
          Option.none()
        );
        const received = yield* collect(stream, 1);
        yield* Effect.sleep("200 millis");
        const root = yield* fresh("A comment was added", {
          kind: "system",
          system: { _tag: "unknown", subtype: "list_record_comment" },
        });
        yield* setup.apply([upsert(root, GENERAL)]);
        yield* setup.apply([
          upsert(yield* fresh("Shipped in 1.4", inThread(root.id)), GENERAL),
        ]);
        expect(notices(yield* Fiber.join(received))).toMatchObject([
          {
            reason: "message",
            title: "Maya Chen commented in #c0general",
            body: "Shipped in 1.4",
          },
        ]);
        expect(yield* nothingWithin(stream)).toBe(true);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a mention in a thread root or reply follows the thread, as Slack does",
    () =>
      Effect.gen(function* () {
        const setup = yield* workspace("notices_thread_mentions");
        yield* setup.apply([
          {
            ...maya,
            member: { ...maya.member, externalId: ME, name: "Charlie Lamb" },
          },
        ]);
        const stream = yield* (yield* Notices).stream(
          setup.owner,
          Option.none()
        );
        const received = yield* collect(stream, 4);
        yield* Effect.sleep("200 millis");
        const mentionedRoot = yield* fresh("unused");
        const plainRoot = yield* fresh("plain root");
        const unrelated = yield* fresh("unrelated root");
        yield* setup.apply([
          upsert({ ...mentionedRoot, content: mentioning("root") }, GENERAL),
          upsert(plainRoot, GENERAL),
          upsert(unrelated, GENERAL),
        ]);
        yield* setup.apply([
          upsert(
            {
              ...(yield* fresh("unused", inThread(plainRoot.id))),
              content: mentioning("reply"),
            },
            GENERAL
          ),
        ]);
        yield* setup.apply([
          upsert(
            yield* fresh("after root mention", inThread(mentionedRoot.id)),
            GENERAL
          ),
          upsert(
            yield* fresh("after reply mention", inThread(plainRoot.id)),
            GENERAL
          ),
          upsert(yield* fresh("not mine", inThread(unrelated.id)), GENERAL),
        ]);
        const shown = notices(yield* Fiber.join(received));
        expect(
          shown.map((notice) => [notice.reason, notice.body.trim()])
        ).toEqual([
          ["mention", "@Charlie Lamb root"],
          ["mention", "@Charlie Lamb reply"],
          ["reply", "after root mention"],
          ["reply", "after reply mention"],
        ]);
        expect(yield* nothingWithin(stream)).toBe(true);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a reply that arrives before my thread root still notifies once",
    () =>
      Effect.gen(function* () {
        const setup = yield* workspace("notices_late_root");
        const stream = yield* (yield* Notices).stream(
          setup.owner,
          Option.none()
        );
        const received = yield* collect(stream, 1);
        yield* Effect.sleep("200 millis");
        const root = yield* fresh("my late root", {
          author: { _tag: "Member", memberId: ME },
        });
        const early = yield* fresh("early reply", inThread(root.id));
        yield* setup.apply([upsert(early, GENERAL)]);
        yield* setup.apply([upsert(root, GENERAL)]);
        yield* setup.apply([upsert(root, GENERAL)]);
        expect(
          notices(yield* Fiber.join(received)).map((notice) => [
            notice.reason,
            notice.body,
          ])
        ).toEqual([["reply", "early reply"]]);
        expect(yield* nothingWithin(stream)).toBe(true);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a reconnect resumes after the last notice without loss or repeats",
    () =>
      Effect.gen(function* () {
        const setup = yield* workspace("notices_resume");
        const service = yield* Notices;
        const cursor = yield* Effect.scoped(
          Effect.gen(function* () {
            const stream = yield* service.stream(setup.owner, Option.none());
            const received = yield* collect(stream, 1);
            yield* Effect.sleep("200 millis");
            yield* setup.apply([upsert(yield* fresh("before the drop"), DM)]);
            const [first] = yield* Fiber.join(received);
            return first?.cursor ?? "";
          })
        );
        yield* setup.apply([upsert(yield* fresh("while away"), DM)]);
        const resumed = yield* service.stream(
          setup.owner,
          decodeNoticeCursor(cursor)
        );
        const received = yield* collect(resumed, 2);
        yield* Effect.sleep("200 millis");
        yield* setup.apply([upsert(yield* fresh("back"), DM)]);
        expect(
          notices(yield* Fiber.join(received)).map((notice) => notice.body)
        ).toEqual(["while away", "back"]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "replays a claimed notice when its feed disconnects before acknowledging it",
    () =>
      Effect.gen(function* () {
        const setup = yield* workspace("notices_unacknowledged");
        const service = yield* Notices;
        const competing = yield* service.stream(setup.owner, Option.none());
        const [competingOpen] = yield* Stream.runCollect(
          competing.pipe(Stream.take(1))
        ).pipe(Effect.map(Chunk.toReadonlyArray));
        const [started, delivered] = yield* Effect.scoped(
          Effect.gen(function* () {
            const stream = yield* service.stream(setup.owner, Option.none());
            const frames = yield* collectFrames(stream, 2);
            yield* setup.apply([upsert(yield* fresh("interrupted DM"), DM)]);
            return yield* Fiber.join(frames);
          })
        );
        expect(delivered).toMatchObject({ notice: { body: "interrupted DM" } });

        const framesAfter = (cursor: string | undefined) =>
          Effect.scoped(
            Effect.flatMap(
              service.stream(setup.owner, decodeNoticeCursor(cursor)),
              (stream) =>
                stream.pipe(
                  Stream.take(1),
                  Stream.runCollect,
                  Effect.map(Chunk.toReadonlyArray)
                )
            )
          );
        expect(
          (yield* framesAfter(competingOpen?.cursor)).some(isEnvelope)
        ).toBe(false);
        expect(yield* framesAfter(started?.cursor)).toEqual([delivered]);
        expect((yield* framesAfter(delivered?.cursor)).some(isEnvelope)).toBe(
          false
        );
      }).pipe(Effect.scoped)
  );

  it.effect(
    "every step sends the current cursor, even when nothing notifies",
    () =>
      Effect.gen(function* () {
        const setup = yield* workspace("notices_cursor");
        const stream = yield* (yield* Notices).stream(
          setup.owner,
          Option.none()
        );
        const frames = yield* collectFrames(stream, 2);
        yield* Effect.sleep("200 millis");
        yield* setup.apply([upsert(yield* fresh("muted chatter"), QUIET)]);
        const [opened, stepped] = yield* Fiber.join(frames);
        const head = yield* eventHead(setup.workspaceId);
        expect(opened === undefined || isNotice(opened)).toBe(false);
        expect(stepped === undefined || isNotice(stepped)).toBe(false);
        expect(
          Option.map(
            decodeNoticeCursor(stepped?.cursor),
            (cursor) => cursor.seqs[setup.workspaceId]
          )
        ).toEqual(Option.some(head));
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a resume far behind the head pages one bounded page and catches up",
    () =>
      Effect.gen(function* () {
        const setup = yield* workspace("notices_cap");
        const db = yield* Database;
        yield* Effect.promise(() =>
          db
            .update(chatWorkspace)
            .set({ eventSeq: sql`${chatWorkspace.eventSeq} + 5000` })
            .where(eq(chatWorkspace.id, setup.workspaceId))
        );
        yield* setup.apply([upsert(yield* fresh("after the gap"), DM)]);
        const head = yield* eventHead(setup.workspaceId);
        yield* Ref.set(listedAfter, []);
        const stale = encodeNoticeCursor({
          since: 0,
          remindersAt: 0,
          seqs: { [setup.workspaceId]: 0 },
        });
        const stream = yield* (yield* Notices).stream(
          setup.owner,
          decodeNoticeCursor(stale)
        );
        const [delivered] = yield* Fiber.join(yield* collect(stream, 1));
        expect(delivered?.notice.body).toBe("after the gap");
        expect(
          Option.map(
            decodeNoticeCursor(delivered?.cursor),
            (cursor) => cursor.seqs[setup.workspaceId]
          )
        ).toEqual(Option.some(head));
        const listed = yield* Ref.get(listedAfter);
        expect(listed.length).toBe(1);
        expect(listed.every((after) => after >= head - RESUME_LIMIT)).toBe(
          true
        );
      }).pipe(Effect.scoped)
  );

  it.effect("each row follows its own Desktop and In app choices", () =>
    Effect.gen(function* () {
      const setup = yield* workspace("notices_rows");
      const prefs = yield* ChatPreferencesStore;
      const inAppOnly = noticeSettingsWith(
        (yield* prefs.get(setup.owner)).notices,
        "dm",
        "desktop",
        false
      );
      yield* prefs.set(setup.owner, { notices: inAppOnly });
      const stream = yield* (yield* Notices).stream(setup.owner, Option.none());
      const received = yield* collect(stream, 1);
      yield* Effect.sleep("200 millis");
      yield* setup.apply([upsert(yield* fresh("in app only"), DM)]);
      const [notice] = notices(yield* Fiber.join(received));
      expect(notice).toMatchObject({
        reason: "dm",
        delivery: "inApp",
        inApp: true,
      });
      yield* prefs.set(setup.owner, {
        notices: noticeSettingsWith(inAppOnly, "dm", "inApp", false),
      });
      expect(
        yield* silentDuring(
          setup.owner,
          Effect.flatMap(fresh("nowhere"), (nowhere) =>
            setup.apply([upsert(nowhere, DM)])
          )
        )
      ).toBe(true);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "Slack-sourced notices wait for Slack to close unless told to notify in both",
    () =>
      Effect.gen(function* () {
        const setup = yield* workspace("notices_slack_open");
        const prefs = yield* ChatPreferencesStore;
        yield* Ref.set(slackOpen, true);
        expect(
          yield* silentDuring(
            setup.owner,
            Effect.flatMap(fresh("Slack has this"), (slackHas) =>
              setup.apply([upsert(slackHas, DM)])
            )
          )
        ).toBe(true);
        yield* prefs.set(setup.owner, {
          notices: noticeSettingsWith(
            (yield* prefs.get(setup.owner)).notices,
            "dm",
            "slackOpen",
            true
          ),
        });
        const stream = yield* (yield* Notices).stream(
          setup.owner,
          Option.none()
        );
        const received = yield* collect(stream, 1);
        yield* Effect.sleep("200 millis");
        yield* setup.apply([upsert(yield* fresh("both"), DM)]);
        const [notice] = notices(yield* Fiber.join(received));
        expect(notice).toMatchObject({ reason: "dm", body: "both" });
      }).pipe(Effect.ensuring(Ref.set(slackOpen, false)), Effect.scoped)
  );

  it.effect(
    "a todo assigned to me by someone else notifies and opens the todo, my own edits do not",
    () =>
      Effect.gen(function* () {
        const setup = yield* workspace("notices_todo");
        const db = yield* Database;
        const sealed = yield* SealedTables;
        const scope = {
          organizationId: setup.owner.organizationId,
          workspaceId: setup.workspaceId,
        };
        yield* setup.apply([
          conversation(GENERAL, {
            tabs: [{ kind: "list", label: "Launch", fileId: LIST }],
          }),
        ]);
        const row = {
          itemId: "Rec0FIX",
          title: "Fix sync retry",
          assigneeIds: [],
          creatorId: null,
          status: null,
          done: false,
          commentCount: 0,
          updatedAt: new Date(0),
        };
        yield* replaceTaskRows(
          db,
          sealed,
          scope,
          LIST,
          () =>
            Option.some({ change: { before: [], after: [row] }, events: [] }),
          new Date()
        );
        const stream = yield* (yield* Notices).stream(
          setup.owner,
          Option.none()
        );
        const received = yield* collect(stream, 1);
        yield* Effect.sleep("200 millis");
        const assigned = (actorId: ExternalId) => ({
          _tag: "task.changed" as const,
          fileId: LIST,
          itemId: x(row.itemId),
          change: "assigned" as const,
          actorId,
          assigneeIds: [ME],
          creatorId: null,
        });
        const mine = { ...row, assigneeIds: [ME] };
        yield* replaceTaskRows(
          db,
          sealed,
          scope,
          LIST,
          () =>
            Option.some({
              change: { before: [row], after: [mine] },
              events: [assigned(ME)],
            }),
          new Date()
        );
        yield* replaceTaskRows(
          db,
          sealed,
          scope,
          LIST,
          () =>
            Option.some({
              change: { before: [mine], after: [mine] },
              events: [assigned(MAYA)],
            }),
          new Date()
        );
        const [notice] = notices(yield* Fiber.join(received));
        expect(notice).toMatchObject({
          reason: "todo",
          title: "Maya Chen assigned you",
          body: "Fix sync retry · a list",
          delivery: "native",
          inApp: true,
        });
        expect(notice?.path).toContain(
          `panel=list%3A${LIST}&item=${LIST}%3A${row.itemId}`
        );
      }).pipe(Effect.scoped)
  );
});
