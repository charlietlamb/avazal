import type { BotMessage } from "@avazal/schema/slack/messages";
import { Context, Effect, Layer, Option } from "effect";
import type { StoredReceipt } from "../../repositories/receipt-store";
import type { NoticeView } from "./notice-views";

export class NoticeBlocks extends Context.Tag("@avazal/ambient/NoticeBlocks")<
  NoticeBlocks,
  {
    readonly blocks: (
      receipt: StoredReceipt,
      view: NoticeView
    ) => Effect.Effect<Option.Option<BotMessage>>;
  }
>() {}

export const firstNoticeBlocks = <E, R>(
  layers: readonly Layer.Layer<NoticeBlocks, E, R>[]
): Layer.Layer<NoticeBlocks, E, R> =>
  Layer.effect(
    NoticeBlocks,
    Effect.map(
      Effect.forEach(layers, (layer) => Effect.provide(NoticeBlocks, layer)),
      (all) =>
        NoticeBlocks.of({
          blocks: (receipt, view) =>
            Effect.reduce(
              all,
              Option.none<BotMessage>(),
              (found, { blocks }) =>
                Option.isSome(found)
                  ? Effect.succeed(found)
                  : blocks(receipt, view)
            ),
        })
    )
  );
