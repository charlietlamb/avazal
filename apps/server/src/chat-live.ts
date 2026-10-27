import { ChatActivityDoneLive } from "@avazal/chat/chat-activity-done";
import { ChatDirectoryLive } from "@avazal/chat/chat-directory";
import { ChatDraftsLive } from "@avazal/chat/chat-drafts";
import { ChatEventsLive } from "@avazal/chat/chat-events";
import { ChatHintsLive } from "@avazal/chat/chat-hints";
import { ChatLaterLive } from "@avazal/chat/chat-later";
import { ChatLinksLive } from "@avazal/chat/chat-links";
import { ChatLookupsLive } from "@avazal/chat/chat-lookups";
import { ChatPreferencesStoreLive } from "@avazal/chat/chat-preferences";
import { ChatReadsLive } from "@avazal/chat/chat-reads";
import { ChatSurfaceReadsLive } from "@avazal/chat/chat-surface-reads";
import { ChatRealtimeLive } from "@avazal/chat/realtime";
import { ChatChannelsLive } from "@avazal/chat-sync/chat-channels";
import { ChatMeLive } from "@avazal/chat-sync/chat-me";
import { ChatSearchLive } from "@avazal/chat-sync/chat-search";
import { ChatSurfacesLive } from "@avazal/chat-sync/chat-surfaces";
import { ChatWritesLive } from "@avazal/chat-sync/chat-writes";
import { HistoryNudgeLive } from "@avazal/chat-sync/history-nudge";
import { ReadRefreshLive } from "@avazal/chat-sync/read-refresh";
import { WriteContextLive } from "@avazal/chat-sync/write-context";
import { Layer } from "effect";
import { ChatEngineLive } from "./chat-sync-live";

const ChatWritesWithContextLive = Layer.mergeAll(
  ChatWritesLive,
  ChatChannelsLive,
  ChatMeLive,
  ChatSearchLive,
  ChatSurfacesLive
).pipe(
  Layer.provideMerge(WriteContextLive),
  Layer.provideMerge(ChatSurfaceReadsLive),
  Layer.provideMerge(ChatLookupsLive),
  Layer.provideMerge(ChatDirectoryLive),
  Layer.provideMerge(ChatReadsLive)
);

export const ChatLive = Layer.mergeAll(
  ChatReadsLive,
  ChatEventsLive,
  ChatHintsLive,
  ChatRealtimeLive,
  ChatLinksLive,
  ReadRefreshLive.pipe(Layer.provide(ChatReadsLive)),
  HistoryNudgeLive,
  ChatDraftsLive,
  ChatLaterLive,
  ChatActivityDoneLive,
  ChatPreferencesStoreLive,
  ChatWritesWithContextLive
).pipe(Layer.provideMerge(ChatEngineLive));
