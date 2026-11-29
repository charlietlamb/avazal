import { Context, Effect, Layer } from "effect";
import type { DeliverNotice } from "../../domain/jobs";

export class NoticeDelivery extends Context.Tag(
  "@avazal/ambient/NoticeDelivery"
)<
  NoticeDelivery,
  { readonly deliver: (job: DeliverNotice) => Effect.Effect<void> }
>() {}

export const NoticeDeliveryNoop = Layer.succeed(
  NoticeDelivery,
  NoticeDelivery.of({
    deliver: () => Effect.void.pipe(Effect.withSpan("NoticeDelivery.deliver")),
  })
);
