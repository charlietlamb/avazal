import { chatDelivery } from "@avazal/db/schema";
import type { Session } from "@avazal/schema/principal";
import { eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
import type { Db } from "../db/tx";

export const claimNotice = (
  db: Db,
  session: Session,
  noticeId: string,
  feedId: string
) =>
  Effect.flatMap(Clock.currentTimeMillis, (now) =>
    Effect.promise(() =>
      db
        .insert(chatDelivery)
        .values({
          provider: "notice",
          deliveryId: JSON.stringify([
            session.organizationId,
            session.userId,
            noticeId,
          ]),
          noticeFeedId: feedId,
          receivedAt: new Date(now),
        })
        .onConflictDoUpdate({
          target: [chatDelivery.provider, chatDelivery.deliveryId],
          set: { noticeFeedId: feedId },
          setWhere: eq(chatDelivery.noticeFeedId, feedId),
        })
        .returning({ deliveryId: chatDelivery.deliveryId })
    )
  ).pipe(
    Effect.map((claimed) => claimed.length > 0),
    Effect.withSpan("Notices.claim")
  );
