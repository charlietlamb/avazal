import { Schema } from "effect";
import { StoredChatEvent } from "../chat";

export const CHAT_EVENT_PAGE = 500;

export const ChatEventPage = Schema.Struct({
  events: Schema.Array(StoredChatEvent),
  through: Schema.Number,
});
export type ChatEventPage = typeof ChatEventPage.Type;
