import { ChatEventsLive } from "@avazal/chat/chat-events";
import { ChatHintsLive } from "@avazal/chat/chat-hints";
import { ChatReadsLive } from "@avazal/chat/chat-reads";
import { Layer } from "effect";

export const ChatLive = Layer.mergeAll(
  ChatReadsLive,
  ChatEventsLive,
  ChatHintsLive
);
