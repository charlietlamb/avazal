import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import type { ChatPreferences } from "@avazal/schema/chat/messages/saved";
import type { Notice } from "@avazal/schema/chat/notices/notice";
import type { Session } from "@avazal/schema/principal";
import { Clock, Effect, type Option } from "effect";
import { messageKey } from "../../domain/messages/message-key";
import {
  followSlack,
  messageNoticeRoute,
  noticeReason,
} from "../../domain/notices/notice-rules";
import {
  type SlackClientPresence,
  slackPresenceForNotices,
} from "../../ports/slack-client-presence";
import type { ChatPreferencesStoreShape } from "../chat-preferences";
import type { Db } from "../db/tx";
import { type Viewer, viewersOf } from "../db/viewer";
import type { MessageRef } from "./notice-lookups";
import { messageRef } from "./notice-offer-messages";
import type { NoticeReadsShape } from "./notice-reads";

const messageOffers = (
  reads: NoticeReadsShape,
  viewer: Viewer,
  refs: readonly MessageRef[],
  prefs: ChatPreferences,
  now: Date,
  presence: Option.Option<SlackClientPresence["Type"]>,
  pending: ReadonlyMap<string, Notice>
) =>
  Effect.gen(function* () {
    const [slack, messages] = yield* Effect.all(
      [reads.slackSettings(viewer), reads.messages(viewer, refs)],
      { concurrency: "unbounded" }
    );
    const slackPresence = yield* slackPresenceForNotices(
      presence,
      viewer,
      prefs.notices,
      messages
    );
    const rules = {
      ...followSlack(prefs, slack),
      dndUntil: null,
      me: viewer.memberId,
      notices: prefs.notices,
      ...slackPresence,
      now,
    };
    return messages.flatMap(({ message, facts }) => {
      const id = messageKey(message.conversationId, message.id);
      const notice = pending.get(id);
      if (notice === undefined) {
        return [];
      }
      const reason = noticeReason(facts, rules);
      if (reason === null || reason !== notice.reason) {
        return [];
      }
      const route = messageNoticeRoute(reason, facts.conversationId, rules);
      return route !== null &&
        route.delivery === notice.delivery &&
        route.inApp === (notice.inApp ?? false)
        ? [id]
        : [];
    });
  });

export const currentNoticeOffers = (
  db: Db,
  preferences: ChatPreferencesStoreShape,
  reads: NoticeReadsShape,
  presence: Option.Option<SlackClientPresence["Type"]>,
  session: Session,
  notices: readonly Notice[]
) =>
  Effect.gen(function* () {
    const refs = notices.flatMap(({ id }) => {
      const ref = messageRef(id);
      return ref === null
        ? []
        : [
            {
              conversationId: toConversationId(ref[0]),
              messageId: toExternalId(ref[1]),
            },
          ];
    });
    if (refs.length === 0) {
      return notices;
    }
    const [viewers, prefs, millis] = yield* Effect.all(
      [
        Effect.promise(() =>
          viewersOf(db, session, [
            ...new Set(refs.map((ref) => ref.conversationId)),
          ])
        ),
        preferences.get(session),
        Clock.currentTimeMillis,
      ],
      { concurrency: "unbounded" }
    );
    const byAccount = new Map<string, { viewer: Viewer; refs: MessageRef[] }>();
    for (const ref of refs) {
      const viewer = viewers.get(ref.conversationId);
      if (viewer === undefined) {
        continue;
      }
      const batch = byAccount.get(viewer.accountId);
      if (batch === undefined) {
        byAccount.set(viewer.accountId, { viewer, refs: [ref] });
      } else {
        batch.refs.push(ref);
      }
    }
    const pending = new Map(notices.map((notice) => [notice.id, notice]));
    const allowed = yield* Effect.forEach(
      byAccount.values(),
      ({ viewer, refs }) =>
        messageOffers(
          reads,
          viewer,
          refs,
          prefs,
          new Date(millis),
          presence,
          pending
        ),
      { concurrency: 4 }
    );
    const ids = new Set(allowed.flat());
    return notices.filter(({ id }) => messageRef(id) === null || ids.has(id));
  }).pipe(Effect.withSpan("Notices.currentOfferPolicy"));
