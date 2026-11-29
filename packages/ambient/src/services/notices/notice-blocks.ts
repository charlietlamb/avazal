import type { BotMessage } from "@avazal/schema/slack/messages";
import { Context, type Effect, type Option } from "effect";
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
