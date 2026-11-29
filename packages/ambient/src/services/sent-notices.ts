import { SentNotices } from "@avazal/chat/ports/sent-notices";
import type { Session } from "@avazal/schema/principal";
import { Effect, Layer } from "effect";
import { ReceiptStore } from "../repositories/receipt-store";
import { NoticeViews } from "./notices/notice-views";

export const SentNoticesLive = Layer.effect(
  SentNotices,
  Effect.gen(function* () {
    const receipts = yield* ReceiptStore;
    const notices = yield* NoticeViews;

    const between = (session: Session, from: Date, to: Date) =>
      receipts.noticesFor(session, from, to).pipe(
        Effect.flatMap((found) => notices.views(session, found)),
        Effect.map((views) =>
          views.flatMap(({ template, ...notice }) =>
            template === "welcome" ? [] : [notice]
          )
        ),
        Effect.withSpan("SentNotices.between")
      );

    return SentNotices.of({ between });
  })
);
