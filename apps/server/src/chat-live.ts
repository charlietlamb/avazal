import { ChatDirectoryLive } from "@avazal/chat/chat-directory";
import { ChatDraftsLive } from "@avazal/chat/chat-drafts";
import { ChatEventsLive } from "@avazal/chat/chat-events";
import { ChatHintsLive } from "@avazal/chat/chat-hints";
import { ChatLaterLive } from "@avazal/chat/chat-later";
import { ChatLookupsLive } from "@avazal/chat/chat-lookups";
import { ChatPreferencesStoreLive } from "@avazal/chat/chat-preferences";
import { ChatReadsLive } from "@avazal/chat/chat-reads";
import { ChatChannelsLive } from "@avazal/chat-sync/chat-channels";
import { ChatMeLive } from "@avazal/chat-sync/chat-me";
import { ChatSearchLive } from "@avazal/chat-sync/chat-search";
import { ChatWritesLive } from "@avazal/chat-sync/chat-writes";
import { WriteContextLive } from "@avazal/chat-sync/write-context";
import { Layer } from "effect";
import { ChatEngineLive } from "./chat-sync-live";

const ChatWritesWithContextLive = Layer.mergeAll(
  ChatWritesLive,
  ChatChannelsLive,
  ChatMeLive,
  ChatSearchLive
).pipe(
  Layer.provideMerge(WriteContextLive),
  Layer.provideMerge(ChatLookupsLive),
  Layer.provideMerge(ChatDirectoryLive),
  Layer.provideMerge(ChatReadsLive)
);

export const ChatLive = Layer.mergeAll(
  ChatReadsLive,
  ChatEventsLive,
  ChatHintsLive,
  ChatDraftsLive,
  ChatLaterLive,
  ChatPreferencesStoreLive,
  ChatWritesWithContextLive
).pipe(Layer.provideMerge(ChatEngineLive));
