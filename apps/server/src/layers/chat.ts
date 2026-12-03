import { ReceiptStoreLive } from "@avazal/ambient/repositories/receipt-store";
import { NoticeViewsLive } from "@avazal/ambient/services/notices/notice-views";
import { SentNoticesLive } from "@avazal/ambient/services/sent-notices";
import { ChatBotGrantsLive } from "@avazal/chat/repositories/accounts/chat-bot-grants";
import { ChatActivityDoneLive } from "@avazal/chat/repositories/activity/chat-activity-done";
import { AgentThreadsLive } from "@avazal/chat/repositories/agents/agent-threads";
import { IdentityDirectoryLive } from "@avazal/chat/repositories/agents/identity-directory";
import { ChatEventsLive } from "@avazal/chat/repositories/chat-events";
import { ChatLookupsLive } from "@avazal/chat/repositories/chat-lookups";
import { ChatOperationsLive } from "@avazal/chat/repositories/chat-operations";
import { ChatPreferencesStoreLive } from "@avazal/chat/repositories/chat-preferences";
import { ChatReadsLive } from "@avazal/chat/repositories/chat-reads";
import { ChatAffinityLive } from "@avazal/chat/repositories/members/affinity";
import { ChatDirectoryLive } from "@avazal/chat/repositories/members/chat-directory";
import { ChatDraftsLive } from "@avazal/chat/repositories/messages/chat-drafts";
import { ChatLaterLive } from "@avazal/chat/repositories/messages/chat-later";
import { ChatScheduledMetadataLive } from "@avazal/chat/repositories/messages/chat-scheduled-metadata";
import { NoticeReadsLive } from "@avazal/chat/repositories/notices/notice-reads";
import { ChatSidebarStoreLive } from "@avazal/chat/repositories/sidebar/chat-sidebar-store";
import { ChatSurfaceReadsLive } from "@avazal/chat/repositories/surfaces/surfaces";
import { TaskViewStoreLive } from "@avazal/chat/repositories/surfaces/task-views";
import { AgentClaimsLive } from "@avazal/chat/repositories/tasks/agent-claims";
import { TodoActivityLive } from "@avazal/chat/repositories/tasks/todo-activity";
import { TodoFieldValuesLive } from "@avazal/chat/repositories/tasks/todo-field-values";
import { TodoFieldsLive } from "@avazal/chat/repositories/tasks/todo-fields";
import { AgentInboxLive } from "@avazal/chat/services/agent-inbox";
import { ChatHintsLive } from "@avazal/chat/services/chat-hints";
import { ChatLinksLive } from "@avazal/chat/services/chat-links";
import { NoticesLive } from "@avazal/chat/services/notices";
import { ChatRealtimeLive } from "@avazal/chat/services/realtime";
import { ReminderChangesLive } from "@avazal/chat/services/reminder-changes";
import { HistoryNudgeLive } from "@avazal/chat-sync/services/backfill/history-nudge";
import { ChatChannelsLive } from "@avazal/chat-sync/services/chat-channels";
import { ChatMeLive } from "@avazal/chat-sync/services/chat-me";
import { ChatSearchLive } from "@avazal/chat-sync/services/chat-search";
import { ChatConnectInvitesLive } from "@avazal/chat-sync/services/connections/chat-connect-invites";
import { ChatUsergroupsLive } from "@avazal/chat-sync/services/directory/chat-usergroups";
import { SlackClientPresenceLive } from "@avazal/chat-sync/services/directory/slack-client-presence";
import { ChatMessageImportLive } from "@avazal/chat-sync/services/imports/chat-message-import";
import { ChatMessageImportPlanLive } from "@avazal/chat-sync/services/imports/chat-message-import-plan";
import { ChatSidebarImportLive } from "@avazal/chat-sync/services/imports/chat-sidebar-import";
import { ChatSlackDraftsLive } from "@avazal/chat-sync/services/imports/chat-slack-drafts";
import { ChatSlackSavedLive } from "@avazal/chat-sync/services/imports/chat-slack-saved";
import { ReadRefreshLive } from "@avazal/chat-sync/services/reconcile/read-refresh";
import { ChatFeaturedWorkflowsLive } from "@avazal/chat-sync/services/surfaces/chat-featured-workflows";
import { ChatFollowedThreadsLive } from "@avazal/chat-sync/services/surfaces/chat-followed-threads";
import { ChatSurfacesLive } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { ChatTabTitlesLive } from "@avazal/chat-sync/services/surfaces/chat-tab-titles";
import { ListReadsLive } from "@avazal/chat-sync/services/surfaces/list-reads";
import { TaskCommentsLive } from "@avazal/chat-sync/services/tasks/task-comments";
import { ChatSidebarEditsLive } from "@avazal/chat-sync/services/writes/chat-sidebar-edits";
import { ChatWritesLive } from "@avazal/chat-sync/services/writes/chat-writes";
import { WriteContextLive } from "@avazal/chat-sync/services/writes/write-context";
import { Layer } from "effect";
import { ChatEngineLive } from "./chat-engine";

const ListReadsWithHintsLive = ListReadsLive.pipe(Layer.provide(ChatHintsLive));

const ChatWritesWithContextLive = Layer.mergeAll(
  ChatWritesLive,
  ChatChannelsLive,
  ChatMeLive,
  ChatUsergroupsLive,
  ChatConnectInvitesLive,
  ChatFeaturedWorkflowsLive,
  ChatFollowedThreadsLive,
  ChatSlackSavedLive,
  ChatSlackDraftsLive,
  ChatMessageImportLive,
  ChatMessageImportPlanLive,
  ChatSearchLive,
  ChatSidebarEditsLive,
  ChatSidebarImportLive,
  ChatSurfacesLive,
  ChatTabTitlesLive,
  TaskCommentsLive
).pipe(
  Layer.provideMerge(ListReadsWithHintsLive),
  Layer.provideMerge(ChatScheduledMetadataLive),
  Layer.provideMerge(ChatSidebarStoreLive),
  Layer.provideMerge(ChatLaterLive),
  Layer.provideMerge(ChatDraftsLive),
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
  ChatAffinityLive,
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
  TodoFieldsLive,
  TodoFieldValuesLive,
  TodoActivityLive,
  AgentClaimsLive,
  AgentInboxLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        ChatEventsLive,
        ChatHintsLive,
        NoticeReadsLive,
        ChatBotGrantsLive
      )
    )
  ),
  NoticesLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        ChatEventsLive,
        ChatHintsLive,
        ChatPreferencesStoreLive,
        NoticeReadsLive,
        SentNoticesLive.pipe(
          Layer.provide(Layer.mergeAll(ReceiptStoreLive, NoticeViewsLive))
        ),
        SlackClientPresenceLive.pipe(Layer.provide(ChatWritesWithContextLive))
      )
    )
  ),
  ChatWritesWithContextLive
).pipe(
  Layer.provideMerge(Layer.mergeAll(AgentThreadsLive, IdentityDirectoryLive)),
  Layer.provideMerge(
    ChatEngineLive.pipe(Layer.provide(ListReadsWithHintsLive))
  ),
  Layer.provideMerge(ReminderChangesLive)
);
