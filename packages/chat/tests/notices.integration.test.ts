import { expect } from "bun:test";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { Notice } from "@avazal/schema/chat/notices/notice";
import { it } from "@avazal/testing/effect-test";
import {
  Chunk,
  Clock,
  Effect,
  Fiber,
  Layer,
  Option,
  type Scope,
  Stream,
} from "effect";
import type { ChatChange } from "../src/domain/changes";
import { decodeNoticeCursor } from "../src/domain/notices/notice-cursor";
import { ChatEventsLive } from "../src/repositories/chat-events";
import { ChatPreferencesStore } from "../src/repositories/chat-preferences";
import { NoticeReadsLive } from "../src/repositories/notices/notice-reads";
import { ChatHintsLive } from "../src/services/chat-hints";
import type { NoticeEnvelope } from "../src/services/notice-steps";
import { Notices, NoticesLive } from "../src/services/notices";
import {
  ChatTestLive,
  conversation,
  joined,
  MAYA,
  ME,
  message,
  setUpWorkspace,
  upsert,
  x,
} from "./chat-fixtures";

const Harness = NoticesLive.pipe(
  Layer.provideMerge(
    Layer.mergeAll(ChatEventsLive, ChatHintsLive, NoticeReadsLive)
  ),
  Layer.provideMerge(ChatTestLive)
);

const DM = x("D0MAYA");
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

const workspace = (slug: string) =>
  Effect.gen(function* () {
    const setup = yield* setUpWorkspace(slug);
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

const collect = (
  stream: Stream.Stream<NoticeEnvelope>,
  count: number
): Effect.Effect<
  Fiber.RuntimeFiber<readonly NoticeEnvelope[]>,
  never,
  Scope.Scope
> =>
  Effect.forkScoped(
    stream.pipe(
      Stream.take(count),
      Stream.runCollect,
      Effect.map(Chunk.toReadonlyArray)
    )
  );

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

const nothingWithin = (stream: Stream.Stream<NoticeEnvelope>) =>
  Effect.gen(function* () {
    const fiber = yield* collect(stream, 1);
    yield* Effect.sleep(QUIET_WINDOW);
    return Option.isNone(yield* Fiber.poll(fiber));
  });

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
      const paused = yield* service.stream(setup.owner, Option.none());
      const pending = nothingWithin(paused);
      yield* Effect.sleep("200 millis");
      yield* setup.apply([upsert(yield* fresh("while paused"), DM)]);
      expect(yield* pending).toBe(true);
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
            lastReadMessageId: null,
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
});
