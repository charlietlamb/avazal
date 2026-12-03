import { chatDelivery } from "@avazal/db/schema";
import { NOTICE_LEASE_MS } from "@avazal/schema/api/chat/notices";
import type { Notice } from "@avazal/schema/chat/notices/notice";
import type { Session } from "@avazal/schema/principal";
import { and, eq, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { Clock, Effect, Schema } from "effect";
import type { Db, Tx } from "../db/tx";
import { availableNoticeOffer } from "./notice-offer-availability";
import {
  deliveryKey,
  forDelivery,
  type NoticeOffers,
  recentOffer,
} from "./notice-offers";

export const NOTICE_RELEASE_CHANNEL = "notice_released";

export const NoticeRelease = Schema.parseJson(
  Schema.Struct({
    organizationId: Schema.String,
    userId: Schema.String,
    noticeId: Schema.String,
  })
);
const encodeRelease = Schema.encodeSync(NoticeRelease);

export const claimOfferedNotice = (
  db: Db,
  offers: typeof NoticeOffers.Service,
  session: Session,
  noticeId: string,
  clientId: string
) =>
  Effect.gen(function* () {
    const [pending] = yield* offers.retryable(session, noticeId, clientId);
    if (pending === undefined) {
      return false;
    }
    const now = yield* Clock.currentTimeMillis;
    const [claimed] = yield* Effect.promise(() =>
      db
        .update(chatDelivery)
        .set({
          noticeFeedId: clientId,
          noticeLeaseUntil: new Date(now + NOTICE_LEASE_MS),
        })
        .where(
          and(
            forDelivery(session, noticeId),
            recentOffer(now),
            availableNoticeOffer(db, session, pending, new Date(now)),
            or(
              isNull(chatDelivery.noticeFeedId),
              eq(chatDelivery.noticeFeedId, clientId),
              lte(chatDelivery.noticeLeaseUntil, new Date(now))
            )
          )
        )
        .returning({ deliveryId: chatDelivery.deliveryId })
    );
    return claimed !== undefined;
  }).pipe(Effect.withSpan("Notices.claimOffered"));

export const acknowledgeNotice = (
  db: Db,
  session: Session,
  noticeId: string,
  clientId: string
) =>
  Effect.promise(() =>
    db
      .update(chatDelivery)
      .set({ noticeLeaseUntil: null, noticePayload: null })
      .where(
        and(
          forDelivery(session, noticeId),
          eq(chatDelivery.noticeFeedId, clientId)
        )
      )
      .returning({ deliveryId: chatDelivery.deliveryId })
  ).pipe(
    Effect.map((updated) => updated.length > 0),
    Effect.withSpan("Notices.acknowledge")
  );

export const releaseOfferedNotice = (
  db: Db,
  session: Session,
  noticeId: string,
  clientId: string
) =>
  Effect.promise(() =>
    db.transaction(async (tx) => {
      const [released] = await tx
        .update(chatDelivery)
        .set({ noticeFeedId: null, noticeLeaseUntil: null })
        .where(
          and(
            forDelivery(session, noticeId),
            isNotNull(chatDelivery.noticeLeaseUntil),
            eq(chatDelivery.noticeFeedId, clientId)
          )
        )
        .returning({ deliveryId: chatDelivery.deliveryId });
      if (released === undefined) {
        return false;
      }
      const payload = encodeRelease({
        organizationId: session.organizationId,
        userId: session.userId,
        noticeId,
      });
      await tx.execute(
        sql`SELECT pg_notify(${NOTICE_RELEASE_CHANNEL}, ${payload})`
      );
      return true;
    })
  ).pipe(Effect.withSpan("Notices.releaseOffered"));

const recoverableOffer = (
  db: Db | Tx,
  session: Session,
  notice: Pick<Notice, "id" | "reason">,
  now: number
) =>
  and(
    recentOffer(now),
    availableNoticeOffer(db, session, notice, new Date(now)),
    or(
      isNull(chatDelivery.noticeFeedId),
      lte(chatDelivery.noticeLeaseUntil, new Date(now))
    )
  );

const legacyDelivery = (feedId: string) => ({
  noticeFeedId: feedId,
  noticeLeaseUntil: null,
  noticePayload: null,
});

export const recoverOfferedNotice = (
  db: Db,
  offers: typeof NoticeOffers.Service,
  session: Session,
  id: string,
  feedId: string
) =>
  Effect.gen(function* () {
    const [pending] = yield* offers.retryable(session, id);
    if (pending === undefined) {
      return false;
    }
    const now = yield* Clock.currentTimeMillis;
    const [claimed] = yield* Effect.promise(() =>
      db
        .update(chatDelivery)
        .set(legacyDelivery(feedId))
        .where(
          and(
            forDelivery(session, id),
            recoverableOffer(db, session, pending, now)
          )
        )
        .returning({ deliveryId: chatDelivery.deliveryId })
    );
    return claimed !== undefined;
  }).pipe(Effect.withSpan("Notices.recoverOffered"));

export const claimNotice = (
  db: Db | Tx,
  session: Session,
  notice: Pick<Notice, "id" | "reason">,
  feedId: string
) =>
  Effect.flatMap(Clock.currentTimeMillis, (now) =>
    Effect.promise(() =>
      db
        .insert(chatDelivery)
        .values({
          ...deliveryKey(session, notice.id),
          noticeFeedId: feedId,
          noticeMention: notice.reason === "mention" ? true : null,
          receivedAt: new Date(now),
        })
        .onConflictDoUpdate({
          target: [chatDelivery.provider, chatDelivery.deliveryId],
          set: legacyDelivery(feedId),
          setWhere: or(
            and(
              eq(chatDelivery.noticeFeedId, feedId),
              isNull(chatDelivery.noticeLeaseUntil)
            ),
            recoverableOffer(db, session, notice, now)
          ),
        })
        .returning({ deliveryId: chatDelivery.deliveryId })
    )
  ).pipe(
    Effect.map((claimed) => claimed.length > 0),
    Effect.withSpan("Notices.claim")
  );
