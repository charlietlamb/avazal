import { PinEvent } from "../../schemas/events/inner-events";
import { changesOnly, decoded, type EventHandler } from "./event-handler";

const pin = (pinned: boolean) =>
  decoded(PinEvent, (event) =>
    changesOnly([
      {
        _tag: "MessagePinned",
        conversationId: event.channel_id,
        messageId: event.item.message.ts,
        pinned,
      },
    ])
  );

export const PIN_EVENTS: Readonly<Record<string, EventHandler>> = {
  pin_added: pin(true),
  pin_removed: pin(false),
};
