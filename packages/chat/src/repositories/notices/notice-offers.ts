import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatDelivery } from "@avazal/db/schema";
import type { Notice } from "@avazal/schema/chat/notices/notice";
import type { Session } from "@avazal/schema/principal";
import {
  and,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
} from "drizzle-orm";
import { Clock, Context, Duration, Effect, Layer } from "effect";
import { SlackClientPresence } from "../../ports/slack-client-presence";
import { ChatPreferencesStore } from "../chat-preferences";
import type { Db, Tx } from "../db/tx";
import { NoticeDeliveries } from "../sealing/sealed-tables";
import { availableNoticeOffers } from "./notice-offer-availability";
import { currentNoticeOffers } from "./notice-offer-policy";
import { NoticeReads } from "./notice-reads";

const OFFER_AGE = Duration.toMillis("2 minutes");
const REPLAY_LIMIT = 500;

export const deliveryKey = (session: Session, noticeId: string) => ({
  provider: "notice",
  deliveryId: JSON.stringify([
    session.organizationId,
    session.userId,
    noticeId,
  ]),
});

export const forDelivery = (session: Session, noticeId: string) => {
  const key = deliveryKey(session, noticeId);
  return and(
    eq(chatDelivery.provider, key.provider),
    eq(chatDelivery.deliveryId, key.deliveryId)
  );
};

export const recentOffer = (now: number) =>
  and(
    eq(chatDelivery.provider, "notice"),
    gt(chatDelivery.receivedAt, new Date(now - OFFER_AGE)),
    isNotNull(chatDelivery.noticePayload)
  );

export const discardPendingNoticeOffers = (
  tx: Tx,
  session: Session,
  now: number
) =>
  tx
    .update(chatDelivery)
    .set({ noticePayload: null, noticeLeaseUntil: null })
    .where(
      and(
        eq(chatDelivery.noticeOrganizationId, session.organizationId),
        eq(chatDelivery.noticeUserId, session.userId),
        recentOffer(now)
      )
    );

export const legacyReplay = (feedId?: string) =>
  feedId === undefined
    ? undefined
    : and(
        eq(chatDelivery.noticeFeedId, feedId),
        isNull(chatDelivery.noticeLeaseUntil)
      );

const offerNotice = (
  tx: Tx,
  sealed: typeof SealedTables.Service,
  session: Session,
  notice: Notice,
  legacyFeedId?: string
) =>
  Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const rows = yield* sealed.seal(NoticeDeliveries, [
      {
        ...deliveryKey(session, notice.id),
        noticeOrganizationId: session.organizationId,
        noticeUserId: session.userId,
        noticePayload: notice,
        noticeMention: notice.reason === "mention" ? true : null,
        receivedAt: new Date(now),
      },
    ]);
    return yield* Effect.promise(async () => {
      await tx.insert(chatDelivery).values(rows).onConflictDoNothing();
      const [available] = await tx
        .select({ id: chatDelivery.deliveryId })
        .from(chatDelivery)
        .where(
          and(
            forDelivery(session, notice.id),
            or(recentOffer(now), legacyReplay(legacyFeedId))
          )
        )
        .limit(1);
      return available !== undefined;
    });
  }).pipe(
    Effect.withSpan("Notices.offer", { attributes: { noticeId: notice.id } })
  );

const retryableNotices = (
  db: Db,
  sealed: typeof SealedTables.Service,
  session: Session,
  id?: string,
  clientId?: string
) =>
  Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const rows = yield* Effect.promise(() =>
      db
        .select({
          provider: chatDelivery.provider,
          deliveryId: chatDelivery.deliveryId,
          noticeOrganizationId: chatDelivery.noticeOrganizationId,
          noticePayload: chatDelivery.noticePayload,
        })
        .from(chatDelivery)
        .where(
          and(
            eq(chatDelivery.noticeOrganizationId, session.organizationId),
            eq(chatDelivery.noticeUserId, session.userId),
            id === undefined ? undefined : forDelivery(session, id),
            recentOffer(now),
            or(
              isNull(chatDelivery.noticeFeedId),
              clientId === undefined
                ? undefined
                : eq(chatDelivery.noticeFeedId, clientId),
              lte(chatDelivery.noticeLeaseUntil, new Date(now))
            )
          )
        )
        .orderBy(desc(chatDelivery.receivedAt))
        .limit(REPLAY_LIMIT)
    );
    const opened = yield* sealed.open(NoticeDeliveries, rows);
    return yield* availableNoticeOffers(
      db,
      session,
      opened.flatMap(({ noticePayload }) => noticePayload ?? []),
      new Date(now)
    );
  }).pipe(Effect.withSpan("Notices.retryable"));

export const mentionedNotices = (
  db: Db,
  session: Session,
  ids: readonly string[]
) =>
  Effect.promise(async () => {
    const keys = new Map(
      ids.map((id) => [deliveryKey(session, id).deliveryId, id])
    );
    const rows = await db
      .select({ id: chatDelivery.deliveryId })
      .from(chatDelivery)
      .where(
        and(
          eq(chatDelivery.provider, "notice"),
          eq(chatDelivery.noticeMention, true),
          inArray(chatDelivery.deliveryId, [...keys.keys()])
        )
      );
    return new Set(rows.flatMap(({ id }) => keys.get(id) ?? []));
  }).pipe(Effect.withSpan("Notices.mentioned"));

export const retractOfferedNotice = (db: Db, session: Session, id: string) =>
  Effect.promise(() =>
    db
      .update(chatDelivery)
      .set({ noticePayload: null, noticeLeaseUntil: null })
      .where(forDelivery(session, id))
      .returning({ id: chatDelivery.deliveryId })
  ).pipe(
    Effect.map((rows) => rows.length > 0),
    Effect.withSpan("Notices.retractOffered")
  );

interface NoticeOffersShape {
  readonly offer: (
    tx: Tx,
    session: Session,
    notice: Notice,
    legacyFeedId?: string
  ) => Effect.Effect<boolean>;
  readonly retryable: (
    session: Session,
    id?: string,
    clientId?: string
  ) => Effect.Effect<readonly Notice[]>;
}

export class NoticeOffers extends Context.Tag("@avazal/chat/NoticeOffers")<
  NoticeOffers,
  NoticeOffersShape
>() {}

export const NoticeOffersLive = Layer.effect(
  NoticeOffers,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const preferences = yield* ChatPreferencesStore;
    const reads = yield* NoticeReads;
    const presence = yield* Effect.serviceOption(SlackClientPresence);
    return NoticeOffers.of({
      offer: (tx, session, notice, legacyFeedId) =>
        offerNotice(tx, sealed, session, notice, legacyFeedId),
      retryable: (session, id, clientId) =>
        retryableNotices(db, sealed, session, id, clientId).pipe(
          Effect.flatMap((notices) =>
            currentNoticeOffers(
              db,
              preferences,
              reads,
              presence,
              session,
              notices
            )
          )
        ),
    });
  })
);
