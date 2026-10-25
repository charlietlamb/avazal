import { ChatEventsLive } from "@avazal/chat/chat-events";
import { ChatHintsLive } from "@avazal/chat/chat-hints";
import { ChatLookupsLive } from "@avazal/chat/chat-lookups";
import { ChatReadsLive } from "@avazal/chat/chat-reads";
import { ChatWritesLive } from "@avazal/chat-sync/chat-writes";
import { WriteContextLive } from "@avazal/chat-sync/write-context";
import { Layer } from "effect";
import { ChatEngineLive } from "./chat-sync-live";

const ChatWritesWithContextLive = ChatWritesLive.pipe(
  Layer.provideMerge(WriteContextLive),
  Layer.provideMerge(ChatLookupsLive)
);

export const ChatLive = Layer.mergeAll(
  ChatReadsLive,
  ChatEventsLive,
  ChatHintsLive,
  ChatWritesWithContextLive
).pipe(Layer.provideMerge(ChatEngineLive));
