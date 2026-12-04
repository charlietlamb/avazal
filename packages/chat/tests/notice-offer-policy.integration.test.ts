import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatConversation, chatDelivery } from "@avazal/db/schema";
import { SlackMemberId, toConversationId } from "@avazal/schema/chat/ids";
import type { Notice } from "@avazal/schema/chat/notices/notice";
import type { SlackNotificationSettings } from "@avazal/schema/chat/sidebar/slack-sidebar";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Clock, Effect, Layer, Ref } from "effect";
import { messageKey } from "../src/domain/messages/message-key";
import { SlackClientPresence } from "../src/ports/slack-client-presence";
import { ChatPreferencesStore } from "../src/repositories/chat-preferences";
import {
  claimOfferedNotice,
  LEGACY_OFFER_GRACE_MS,
  recoverOfferedNotice,
} from "../src/repositories/notices/notice-claims";
import {
  forDelivery,
  NoticeOffers,
  NoticeOffersLive,
} from "../src/repositories/notices/notice-offers";
import { NoticeReadsLive } from "../src/repositories/notices/notice-reads";
import {
  ChatSidebarStore,
  ChatSidebarStoreLive,
} from "../src/repositories/sidebar/chat-sidebar-store";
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

const activeAccounts = Ref.unsafeMake(new Set<string>());
const openAccounts = Ref.unsafeMake(new Set<string>());

const isPresent = (accounts: typeof activeAccounts, id: string) =>
  Ref.get(accounts).pipe(Effect.map((present) => present.has(id)));

const updatePresence = (
  accounts: typeof activeAccounts,
  id: string,
  on: boolean
) =>
  Ref.update(accounts, (present) => {
    const updated = new Set(present);
    if (on) {
      updated.add(id);
    } else {
      updated.delete(id);
    }
    return updated;
  });

const Harness = NoticeOffersLive.pipe(
  Layer.provide(
    Layer.succeed(SlackClientPresence, {
      isActive: ({ accountId }) => isPresent(activeAccounts, accountId),
      isOpen: ({ accountId }) => isPresent(openAccounts, accountId),
    })
  ),
  Layer.provide(NoticeReadsLive),
  Layer.provideMerge(ChatSidebarStoreLive),
  Layer.provideMerge(ChatTestLive)
);

const CHANNEL = x("C0OFFERS");
const ROOT = x("100.000000");
const REPLY = "101.000000";
const CLIENT = "0c97f3b9-59f2-4201-8a4e-4e62616d0001";
const OTHER_CLIENT = "0c97f3b9-59f2-4201-8a4e-4e62616d0002";

const setup = (name: string) =>
  Effect.gen(function* () {
    const workspace = yield* setUpWorkspace(name);
    const { accountId, workspaceId, owner } = workspace;
    const db = yield* Database;
    const sidebar = yield* ChatSidebarStore;
    const preferences = yield* ChatPreferencesStore;
    const offers = yield* NoticeOffers;
    const setSlack = (notifications: SlackNotificationSettings) =>
      sidebar.updateSnapshot(
        { accountId, workspaceId, organizationId: owner.organizationId },
        () => ({
          memberId: SlackMemberId.make(ME),
          lastUpdated: 1,
          sections: [],
          notifications,
        })
      );
    yield* workspace.apply([conversation(CHANNEL), joined(CHANNEL)]);
    const [row] = yield* Effect.promise(() =>
      db
        .select({ id: chatConversation.id })
        .from(chatConversation)
        .where(eq(chatConversation.workspaceId, workspaceId))
    );
    if (row === undefined) {
      return yield* Effect.dieMessage("Expected a conversation");
    }
    const conversationId = toConversationId(row.id);
    const prefs = yield* preferences.get(owner);
    const offer = (id: string, reason: Notice["reason"]) =>
      Effect.gen(function* () {
        const notice: Notice = {
          id,
          reason,
          path: "/w/chat",
          place: null,
          delivery: "native",
          inApp: true,
          title: "Maya",
          body: "New message",
          at: new Date(yield* Clock.currentTimeMillis),
        };
        expect(
          yield* preferences.withCurrentNotificationPreferences(
            owner,
            prefs,
            (tx) => offers.offer(tx, owner, notice)
          )
        ).toBe(true);
        return notice;
      });
    return {
      apply: workspace.apply,
      queue: (id: string, reason: Notice["reason"]) =>
        offer(messageKey(conversationId, id), reason),
      queueTodo: () => offer(`todo:${workspaceId}:1`, "todo"),
      queueReminder: () =>
        offer(`${conversationId}:${ROOT}:reminder`, "reminder"),
      setActive: (active: boolean) =>
        updatePresence(activeAccounts, accountId, active),
      setOpen: (open: boolean) => updatePresence(openAccounts, accountId, open),
      setSlack,
      retryable: () => offers.retryable(owner),
      claim: (notice: Notice, clientId = CLIENT) =>
        claimOfferedNotice(db, offers, owner, notice.id, clientId),
      recoverAfterGrace: (notice: Notice) =>
        Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          yield* Effect.promise(() =>
            db
              .update(chatDelivery)
              .set({ receivedAt: new Date(now - LEGACY_OFFER_GRACE_MS) })
              .where(forDelivery(owner, notice.id))
          );
          return yield* recoverOfferedNotice(
            db,
            offers,
            owner,
            notice.id,
            CLIENT
          );
        }),
    };
  });

it.live(Harness, 30_000)("current Slack policy for queued notices", (it) => {
  it.effect(
    "blocks stale global and channel levels but honors a channel override",
    () =>
      Effect.gen(function* () {
        const { apply, claim, queue, retryable, setSlack } =
          yield* setup("offer-level");
        yield* apply([upsert(message(ROOT, "plain message"), CHANNEL)]);
        yield* setSlack({ notifyAbout: "all" });
        const notice = yield* queue(ROOT, "message");
        expect(yield* retryable()).toEqual([notice]);

        yield* setSlack({ notifyAbout: "mentions" });
        expect(yield* retryable()).toEqual([]);
        expect(yield* claim(notice)).toBe(false);

        yield* setSlack({
          notifyAbout: "mentions",
          channels: [{ conversationId: CHANNEL, notifyAbout: "all" }],
        });
        expect(yield* retryable()).toEqual([notice]);
        yield* setSlack({
          notifyAbout: "all",
          channels: [{ conversationId: CHANNEL, desktopPush: false }],
        });
        expect(yield* retryable()).toEqual([]);
        expect(yield* claim(notice)).toBe(false);

        yield* setSlack({ notifyAbout: "all", desktopPush: true });
        expect(yield* claim(notice)).toBe(true);
        expect(yield* claim(notice)).toBe(true);
        expect(yield* claim(notice, OTHER_CLIENT)).toBe(false);

        yield* setSlack({
          notifyAbout: "all",
          channels: [{ conversationId: CHANNEL, notifyAbout: "nothing" }],
        });
        expect(yield* claim(notice)).toBe(false);
      })
  );

  it.effect(
    "blocks stale thread replies without suppressing direct mentions",
    () =>
      Effect.gen(function* () {
        const { apply, claim, queue, recoverAfterGrace, retryable, setSlack } =
          yield* setup("offer-thread");
        const thread = {
          rootId: ROOT,
          replyCount: 0,
          replyMemberIds: [],
          latestReplyAt: null,
          broadcast: false,
          locked: false,
        };
        const mention = "102.000000";
        yield* apply([
          upsert(message(ROOT, "thread root"), CHANNEL),
          upsert(message(REPLY, "thread reply", { thread }), CHANNEL),
          upsert(
            message(
              mention,
              {
                blocks: [
                  {
                    _tag: "Section",
                    inlines: [{ _tag: "MemberMention", memberId: ME }],
                  },
                ],
              },
              { thread }
            ),
            CHANNEL
          ),
        ]);
        yield* setSlack({
          threadReplies: true,
          channels: [{ conversationId: CHANNEL, followAllThreads: true }],
        });
        const reply = yield* queue(REPLY, "reply");
        const direct = yield* queue(mention, "mention");
        expect(yield* retryable()).toHaveLength(2);

        yield* apply([
          {
            _tag: "ThreadStateSet",
            conversationId: CHANNEL,
            rootId: ROOT,
            memberId: ME,
            following: false,
            lastRead: null,
            rewind: false,
            source: "provider",
          },
        ]);
        expect(yield* retryable()).toEqual([direct]);
        expect(yield* claim(reply)).toBe(false);
        expect(yield* recoverAfterGrace(reply)).toBe(false);
        expect(yield* recoverAfterGrace(direct)).toBe(true);
        expect(yield* retryable()).toEqual([]);
      })
  );

  it.effect(
    "leaves queued message alerts to Slack while its client is open",
    () =>
      Effect.gen(function* () {
        const {
          apply,
          claim,
          queue,
          recoverAfterGrace,
          retryable,
          setOpen,
          setSlack,
        } = yield* setup("offer-open");
        yield* apply([upsert(message(ROOT, "plain message"), CHANNEL)]);
        yield* setSlack({ notifyAbout: "all" });
        const notice = yield* queue(ROOT, "message");
        expect(yield* retryable()).toEqual([notice]);

        yield* setOpen(true);
        expect(yield* retryable()).toEqual([]);
        expect(yield* claim(notice)).toBe(false);
        expect(yield* recoverAfterGrace(notice)).toBe(false);

        yield* setOpen(false);
        expect(yield* claim(notice)).toBe(true);
      })
  );

  it.effect(
    "requires current Slack activity for queued @here, not @channel",
    () =>
      Effect.gen(function* () {
        const { apply, claim, queue, recoverAfterGrace, retryable, setActive } =
          yield* setup("offer-here");
        const broadcast = (id: string, range: "here" | "channel") =>
          upsert(
            message(id, {
              blocks: [
                {
                  _tag: "Section",
                  inlines: [{ _tag: "Broadcast", range }],
                },
              ],
            }),
            CHANNEL
          );
        yield* apply([broadcast(ROOT, "here"), broadcast(REPLY, "channel")]);
        yield* setActive(true);
        const here = yield* queue(ROOT, "mention");
        const channel = yield* queue(REPLY, "mention");
        expect(yield* retryable()).toHaveLength(2);

        yield* setActive(false);
        expect(yield* retryable()).toEqual([channel]);
        expect(yield* claim(here)).toBe(false);
        expect(yield* recoverAfterGrace(here)).toBe(false);
        expect(yield* recoverAfterGrace(channel)).toBe(true);

        yield* setActive(true);
        expect(yield* recoverAfterGrace(here)).toBe(true);
      })
  );

  it.effect(
    "rechecks Slack DND for queued list alerts without blocking reminders",
    () =>
      Effect.gen(function* () {
        const {
          apply,
          claim,
          queueReminder,
          queueTodo,
          recoverAfterGrace,
          retryable,
        } = yield* setup("offer-todo-dnd");
        const todo = yield* queueTodo();
        const reminder = yield* queueReminder();
        expect(yield* retryable()).toHaveLength(2);

        const now = yield* Clock.currentTimeMillis;
        yield* apply([
          {
            _tag: "PresenceSeen",
            memberId: ME,
            dndUntil: new Date(now + 60_000),
            at: new Date(now),
          },
        ]);
        expect(yield* retryable()).toEqual([reminder]);
        expect(yield* claim(todo)).toBe(false);
        expect(yield* recoverAfterGrace(todo)).toBe(false);
        expect(yield* recoverAfterGrace(reminder)).toBe(true);

        yield* apply([
          {
            _tag: "PresenceSeen",
            memberId: ME,
            dndUntil: null,
            at: new Date(now + 1),
          },
        ]);
        expect(yield* retryable()).toEqual([todo]);
        yield* apply([
          {
            _tag: "PresenceSeen",
            memberId: ME,
            dndSchedule: { start: new Date(now), end: new Date(now + 60_000) },
            at: new Date(now + 2),
          },
        ]);
        expect(yield* retryable()).toEqual([]);
        expect(yield* claim(todo)).toBe(false);
        expect(yield* recoverAfterGrace(todo)).toBe(false);

        yield* apply([
          {
            _tag: "PresenceSeen",
            memberId: ME,
            dndSchedule: null,
            at: new Date(now + 3),
          },
        ]);
        expect(yield* recoverAfterGrace(todo)).toBe(true);
      })
  );
});
