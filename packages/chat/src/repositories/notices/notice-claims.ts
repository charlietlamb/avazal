import { chatDelivery } from "@avazal/db/schema";
import { NOTICE_LEASE_MS } from "@avazal/schema/api/chat/notices";
import type { Notice } from "@avazal/schema/chat/notices/notice";
import type { Session } from "@avazal/schema/principal";
import { and, eq, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { Clock, Duration, Effect, Schema } from "effect";
import type { Db } from "../db/tx";
import { availableNoticeOffer } from "./notice-offer-availability";
import {
  forDelivery,
  legacyReplay,
  type NoticeOffers,
  recentOffer,
} from "./notice-offers";

export const LEGACY_OFFER_GRACE_MS = Duration.toMillis("1 second");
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
  }).pipe(
    Effect.withSpan("Notices.claimOffered", { attributes: { noticeId } })
  );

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
    Effect.withSpan("Notices.acknowledge", { attributes: { noticeId } })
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

export const recoverOfferedNotice = (
  db: Db,
  offers: typeof NoticeOffers.Service,
  session: Session,
  id: string,
  feedId: string,
  replay?: Notice
) =>
  Effect.gen(function* () {
    const [pending] = yield* offers.retryable(session, id);
    const notice = pending ?? replay;
    if (notice === undefined) {
      return false;
    }
    const now = yield* Clock.currentTimeMillis;
    const [claimed] = yield* Effect.promise(() =>
      db
        .update(chatDelivery)
        .set({
          noticeFeedId: feedId,
          noticeLeaseUntil: null,
          noticePayload: null,
        })
        .where(
          and(
            forDelivery(session, id),
            availableNoticeOffer(db, session, notice, new Date(now)),
            or(
              replay === undefined ? undefined : legacyReplay(feedId),
              pending === undefined
                ? undefined
                : and(
                    recentOffer(now),
                    lte(
                      chatDelivery.receivedAt,
                      new Date(now - LEGACY_OFFER_GRACE_MS)
                    ),
                    or(
                      isNull(chatDelivery.noticeFeedId),
                      lte(chatDelivery.noticeLeaseUntil, new Date(now))
                    )
                  )
            )
          )
        )
        .returning({ deliveryId: chatDelivery.deliveryId })
    );
    return claimed !== undefined;
  }).pipe(Effect.withSpan("Notices.recoverOffered"));
