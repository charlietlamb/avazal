import { ChatActivityDoneLive } from "@avazal/chat/chat-activity-done";
import { ChatBotGrantsLive } from "@avazal/chat/chat-bot-grants";
import { ChatDirectoryLive } from "@avazal/chat/chat-directory";
import { ChatDraftsLive } from "@avazal/chat/chat-drafts";
import { ChatEventsLive } from "@avazal/chat/chat-events";
import { ChatHintsLive } from "@avazal/chat/chat-hints";
import { ChatLaterLive } from "@avazal/chat/chat-later";
import { ChatLinksLive } from "@avazal/chat/chat-links";
import { ChatLookupsLive } from "@avazal/chat/chat-lookups";
import { ChatOperationsLive } from "@avazal/chat/chat-operations";
import { ChatPreferencesStoreLive } from "@avazal/chat/chat-preferences";
import { ChatReadsLive } from "@avazal/chat/chat-reads";
import { ChatScheduledMetadataLive } from "@avazal/chat/chat-scheduled-metadata";
import { ChatSidebarStoreLive } from "@avazal/chat/chat-sidebar-store";
import { ChatSurfaceReadsLive } from "@avazal/chat/chat-surface-reads";
import { NoticeReadsLive } from "@avazal/chat/notice-reads";
import { NoticesLive } from "@avazal/chat/notices";
import { ChatRealtimeLive } from "@avazal/chat/realtime";
import { TaskViewStoreLive } from "@avazal/chat/task-views";
import { ChatChannelsLive } from "@avazal/chat-sync/chat-channels";
import { ChatConnectInvitesLive } from "@avazal/chat-sync/chat-connect-invites";
import { ChatFeaturedWorkflowsLive } from "@avazal/chat-sync/chat-featured-workflows";
import { ChatFollowedThreadsLive } from "@avazal/chat-sync/chat-followed-threads";
import { ChatMeLive } from "@avazal/chat-sync/chat-me";
import { ChatMessageImportLive } from "@avazal/chat-sync/chat-message-import";
import { ChatMessageImportPlanLive } from "@avazal/chat-sync/chat-message-import-plan";
import { ChatSearchLive } from "@avazal/chat-sync/chat-search";
import { ChatSidebarEditsLive } from "@avazal/chat-sync/chat-sidebar-edits";
import { ChatSidebarImportLive } from "@avazal/chat-sync/chat-sidebar-import";
import { ChatSurfacesLive } from "@avazal/chat-sync/chat-surfaces";
import { ChatTabTitlesLive } from "@avazal/chat-sync/chat-tab-titles";
import { ChatUsergroupsLive } from "@avazal/chat-sync/chat-usergroups";
import { ChatWritesLive } from "@avazal/chat-sync/chat-writes";
import { HistoryNudgeLive } from "@avazal/chat-sync/history-nudge";
import { ReadRefreshLive } from "@avazal/chat-sync/read-refresh";
import { TaskCommentsLive } from "@avazal/chat-sync/task-comments";
import { WriteContextLive } from "@avazal/chat-sync/write-context";
import { Layer } from "effect";
import { ChatEngineLive } from "./chat-engine";

const ChatWritesWithContextLive = Layer.mergeAll(
  ChatWritesLive,
  ChatChannelsLive,
  ChatMeLive,
  ChatUsergroupsLive,
  ChatConnectInvitesLive,
  ChatFeaturedWorkflowsLive,
  ChatFollowedThreadsLive,
  ChatMessageImportLive,
  ChatMessageImportPlanLive,
  ChatSearchLive,
  ChatSidebarEditsLive,
  ChatSidebarImportLive,
  ChatSurfacesLive,
  ChatTabTitlesLive,
  TaskCommentsLive
).pipe(
  Layer.provideMerge(ChatScheduledMetadataLive),
  Layer.provideMerge(ChatSidebarStoreLive),
  Layer.provideMerge(WriteContextLive),
  Layer.provideMerge(ChatOperationsLive),
  Layer.provideMerge(ChatBotGrantsLive),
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
  TaskViewStoreLive,
  NoticesLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        ChatEventsLive,
        ChatHintsLive,
        ChatPreferencesStoreLive,
        NoticeReadsLive
      )
    )
  ),
  ChatWritesWithContextLive
).pipe(Layer.provideMerge(ChatEngineLive));
