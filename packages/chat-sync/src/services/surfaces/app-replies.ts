import { Context, type Effect } from "effect";
import type { LiveMessage } from "./message-arrivals";

export type AppReply = LiveMessage;

export class AppReplies extends Context.Tag("@avazal/chat-sync/AppReplies")<
  AppReplies,
  { readonly seen: (reply: AppReply) => Effect.Effect<void> }
>() {}
