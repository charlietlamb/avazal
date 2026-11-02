import { MembershipLive } from "@avazal/auth/membership";
import { AvazalApi } from "@avazal/schema/avazal-api";
import {
  HttpApiBuilder,
  HttpApp,
  type HttpRouter,
  HttpServer,
} from "@effect/platform";
import { Effect, Layer } from "effect";
import { errorEnvelope } from "../http/error-envelope";
import { AuthenticationLive } from "./authentication";
import { listCalendars, selectCalendars } from "./calendar/calendars";
import {
  calendarEventDetail,
  respondToCalendarEvent,
} from "./calendar/event-detail";
import { listCalendarEvents } from "./calendar/events";
import {
  ChangeRequestsServiceLive,
  changeRequestAccess,
  startChangeRequest,
} from "./change-requests";
import {
  chatChannelDirectory,
  chatConversationAction,
  chatConversationMembers,
  chatCreateChannel,
  chatInviteMembers,
  chatKickMember,
  chatOpenDm,
  chatUpdateConversation,
} from "./chat/channels";
import { chatConnectInvites, chatConnectWrite } from "./chat/connect-invites";
import { listChatEvents, streamChatEvents } from "./chat/events";
import {
  chatFeaturedWorkflows,
  chatMutateFeaturedWorkflows,
} from "./chat/featured-workflows";
import { chatImportFollowedThreads } from "./chat/followed-threads";
import {
  chatImportSettings,
  setChatChannelImport,
  setChatImportMode,
} from "./chat/import-settings";
import {
  chatImportMessages,
  chatMessageImportPlan,
} from "./chat/message-import";
import {
  chatMember,
  chatMembers,
  chatOperationReceipt,
  chatResolveMembers,
  chatSetDnd,
  chatSetPhoto,
  chatSetPresence,
  chatSetProfile,
  chatSetStatus,
  chatUsergroups,
  chatWriteUsergroup,
} from "./chat/people";
import {
  chatActivity,
  chatConversation,
  chatConversationLink,
  chatEmoji,
  chatFile,
  chatMessages,
  chatReplies,
  chatSidebar,
  chatThreads,
  chatWorkspaceLink,
} from "./chat/read";
import {
  realtimeHeartbeat,
  realtimeRead,
  realtimeTyping,
} from "./chat/realtime";
import {
  chatActivityDone,
  chatDeleteDraft,
  chatDeleteLater,
  chatDrafts,
  chatLater,
  chatMarkActivityDone,
  chatPreferences,
  chatSaveDraft,
  chatSaveLater,
  chatSetPreferences,
  chatUndoActivityDone,
} from "./chat/saved";
import { chatSearch } from "./chat/search";
import {
  chatEditSidebarSections,
  chatImportSidebarSections,
  chatResetSidebarSections,
} from "./chat/sidebar-sections";
import {
  chatAddBookmark,
  chatBookmarks,
  chatCanvas,
  chatCommentOnTask,
  chatConversationFiles,
  chatCreateTask,
  chatEditBookmark,
  chatHuddles,
  chatPins,
  chatRemoveBookmark,
  chatSaveTaskView,
  chatSent,
  chatTabTitles,
  chatTaskComments,
  chatTasks,
  chatTaskView,
  chatUpdateTask,
  chatWorkspaceFiles,
} from "./chat/surfaces";
import {
  disconnectChatAccount,
  listChatProviders,
  listChatWorkspaces,
  reimportChatWorkspace,
  setChatHistory,
} from "./chat/workspaces";
import {
  chatAction,
  chatEdit,
  chatForward,
  chatLink,
  chatPin,
  chatReact,
  chatRemove,
  chatSchedule,
  chatScheduled,
  chatSend,
  chatUnpin,
  chatUnreact,
  chatUnschedule,
  chatUpload,
} from "./chat/write";
import { contactDetail } from "./contacts/detail";
import { listContacts } from "./contacts/list";
import { searchContacts } from "./contacts/search";
import { updateContact } from "./contacts/update";
import { DocumentsApiLive } from "./documents";
import { linkIcon, linkImage } from "./links/media";
import { linkTitles } from "./links/titles";
import {
  downloadAttachment,
  removeAttachment,
  uploadAttachment,
  uploadAttachmentContent,
} from "./mail/attachments";
import {
  createCompose,
  forwardMessage,
  getCompose,
  listCompose,
  removeCompose,
  saveCompose,
  sendCompose,
  sendersCompose,
} from "./mail/compose";
import {
  aiSettings,
  discardDraft,
  editDraft,
  keepDraft,
  requestDraft,
  sendReply,
  updateAiSettings,
} from "./mail/drafts";
import { listEvents, streamEvents } from "./mail/events";
import { proxyImage } from "./mail/images";
import {
  applyThreadLabel,
  createLabel,
  listLabels,
  previewLabel,
  removeLabel,
  updateLabel,
} from "./mail/labels";
import {
  cancelSend,
  listScheduledSends,
  rescheduleSend,
  sendNowSend,
} from "./mail/outbox";
import {
  actOnThread,
  getThread,
  listThreads,
  setSenderOverride,
} from "./mail/threads";
import { resolveRefs } from "./refs/resolve";
import { searchRefs } from "./refs/search";
import { confirmMeeting, draftHolds, placeHolds } from "./scheduling/holds";
import { suggestSlots } from "./scheduling/suggest";
import { billingAccess, billingAccount } from "./settings/billing";
import { listMailboxes, listSenders, reimportMailbox } from "./settings/mail";
import {
  organizationSettings,
  refreshBrand,
  setAutoJoin,
} from "./settings/organization";
import {
  getSchedulingPreferences,
  rememberTimeZone,
  updateSchedulingPreferences,
} from "./settings/scheduling";
import {
  checkSendingDomain,
  requestPermission,
  sendingHealthOverview,
  sendVerdict,
  setUpPostmaster,
  setWarmUp,
} from "./settings/sending-health";
import { calendarPush } from "./webhooks/calendar";
import { gmailPush } from "./webhooks/gmail";
import { slackEvents, slackInteractivity } from "./webhooks/slack";

const InboxLive = HttpApiBuilder.group(AvazalApi, "inbox", (handlers) =>
  handlers
    .handle("threads", listThreads)
    .handle("thread", getThread)
    .handle("act", actOnThread)
    .handle("senderOverride", setSenderOverride)
);

const LabelsLive = HttpApiBuilder.group(AvazalApi, "labels", (handlers) =>
  handlers
    .handle("list", listLabels)
    .handle("create", createLabel)
    .handle("update", updateLabel)
    .handle("remove", removeLabel)
    .handle("preview", previewLabel)
    .handle("applyToThread", applyThreadLabel)
);

const DraftsLive = HttpApiBuilder.group(AvazalApi, "drafts", (handlers) =>
  handlers
    .handle("request", requestDraft)
    .handle("edit", editDraft)
    .handle("discard", discardDraft)
    .handle("keep", keepDraft)
    .handle("reply", sendReply)
    .handle("settings", aiSettings)
    .handle("updateSettings", updateAiSettings)
);

const ComposeLive = HttpApiBuilder.group(AvazalApi, "compose", (handlers) =>
  handlers
    .handle("list", listCompose)
    .handle("create", createCompose)
    .handle("get", getCompose)
    .handle("save", saveCompose)
    .handle("remove", removeCompose)
    .handle("senders", sendersCompose)
    .handle("send", sendCompose)
    .handle("forward", forwardMessage)
);

const OutboxLive = HttpApiBuilder.group(AvazalApi, "outbox", (handlers) =>
  handlers
    .handle("cancel", cancelSend)
    .handle("reschedule", rescheduleSend)
    .handle("sendNow", sendNowSend)
    .handle("scheduled", listScheduledSends)
);

const AttachmentsLive = HttpApiBuilder.group(
  AvazalApi,
  "attachments",
  (handlers) =>
    handlers
      .handle("upload", uploadAttachment)
      .handle("content", uploadAttachmentContent)
      .handle("remove", removeAttachment)
      .handle("download", downloadAttachment)
);

const ImagesLive = HttpApiBuilder.group(AvazalApi, "images", (handlers) =>
  handlers.handle("proxy", proxyImage)
);

const MailEventsLive = HttpApiBuilder.group(
  AvazalApi,
  "mailEvents",
  (handlers) =>
    handlers.handle("stream", streamEvents).handle("list", listEvents)
);

const MailSettingsLive = HttpApiBuilder.group(
  AvazalApi,
  "mailSettings",
  (handlers) =>
    handlers
      .handle("mailboxes", listMailboxes)
      .handle("reimport", reimportMailbox)
      .handle("senders", listSenders)
);

const SendingHealthLive = HttpApiBuilder.group(
  AvazalApi,
  "sendingHealth",
  (handlers) =>
    handlers
      .handle("overview", sendingHealthOverview)
      .handle("check", checkSendingDomain)
      .handle("warmUp", setWarmUp)
      .handle("postmaster", setUpPostmaster)
      .handle("requestPermission", requestPermission)
      .handle("verdict", sendVerdict)
);

const BillingLive = HttpApiBuilder.group(AvazalApi, "billing", (handlers) =>
  handlers.handle("account", billingAccount).handle("access", billingAccess)
);

const ChangeRequestsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "changeRequests",
  (handlers) =>
    handlers
      .handle("access", changeRequestAccess)
      .handle("start", startChangeRequest)
).pipe(Layer.provide(ChangeRequestsServiceLive));

const OrganizationLive = HttpApiBuilder.group(
  AvazalApi,
  "organization",
  (handlers) =>
    handlers
      .handle("settings", organizationSettings)
      .handle("autoJoin", setAutoJoin)
      .handle("refreshBrand", refreshBrand)
);

const SchedulingLive = HttpApiBuilder.group(
  AvazalApi,
  "scheduling",
  (handlers) =>
    handlers
      .handle("preferences", getSchedulingPreferences)
      .handle("updatePreferences", updateSchedulingPreferences)
      .handle("rememberTimeZone", rememberTimeZone)
      .handle("suggest", suggestSlots)
      .handle("hold", placeHolds)
      .handle("confirm", confirmMeeting)
      .handle("holds", draftHolds)
);

const ContactsLive = HttpApiBuilder.group(AvazalApi, "contacts", (handlers) =>
  handlers
    .handle("search", searchContacts)
    .handle("list", listContacts)
    .handle("detail", contactDetail)
    .handle("update", updateContact)
);

const CalendarLive = HttpApiBuilder.group(AvazalApi, "calendar", (handlers) =>
  handlers
    .handle("listEvents", listCalendarEvents)
    .handle("eventDetail", calendarEventDetail)
    .handle("respondToEvent", respondToCalendarEvent)
    .handle("listCalendars", listCalendars)
    .handle("selectCalendars", selectCalendars)
);

const LinkTitlesLive = HttpApiBuilder.group(AvazalApi, "links", (handlers) =>
  handlers
    .handle("titles", linkTitles)
    .handle("icon", linkIcon)
    .handle("image", linkImage)
);

const RefsLive = HttpApiBuilder.group(AvazalApi, "refs", (handlers) =>
  handlers.handle("resolve", resolveRefs).handle("search", searchRefs)
);

const ChatWorkspacesLive = HttpApiBuilder.group(
  AvazalApi,
  "chatWorkspaces",
  (handlers) =>
    handlers
      .handle("list", listChatWorkspaces)
      .handle("providers", listChatProviders)
      .handle("reimport", reimportChatWorkspace)
      .handle("setHistory", setChatHistory)
      .handle("importSettings", chatImportSettings)
      .handle("setImportMode", setChatImportMode)
      .handle("setChannelImport", setChatChannelImport)
      .handle("disconnect", disconnectChatAccount)
);

const ChatReadLive = HttpApiBuilder.group(AvazalApi, "chatRead", (handlers) =>
  handlers
    .handle("sidebar", chatSidebar)
    .handle("conversation", chatConversation)
    .handle("messages", chatMessages)
    .handle("replies", chatReplies)
    .handle("featuredWorkflows", chatFeaturedWorkflows)
    .handle("activity", chatActivity)
    .handle("threads", chatThreads)
    .handle("emoji", chatEmoji)
    .handle("file", chatFile)
    .handle("conversationLink", chatConversationLink)
    .handle("workspaceLink", chatWorkspaceLink)
);

const ChatPeopleLive = HttpApiBuilder.group(
  AvazalApi,
  "chatPeople",
  (handlers) =>
    handlers
      .handle("member", chatMember)
      .handle("members", chatMembers)
      .handle("resolveMembers", chatResolveMembers)
      .handle("usergroups", chatUsergroups)
      .handle("writeUsergroup", chatWriteUsergroup)
      .handle("setPhoto", chatSetPhoto)
      .handle("operationReceipt", chatOperationReceipt)
      .handle("connectInvites", chatConnectInvites)
      .handle("connectWrite", chatConnectWrite)
      .handle("setStatus", chatSetStatus)
      .handle("setDnd", chatSetDnd)
      .handle("setPresence", chatSetPresence)
      .handle("setProfile", chatSetProfile)
);

const ChatChannelsLive = HttpApiBuilder.group(
  AvazalApi,
  "chatChannels",
  (handlers) =>
    handlers
      .handle("directory", chatChannelDirectory)
      .handle("create", chatCreateChannel)
      .handle("update", chatUpdateConversation)
      .handle("act", chatConversationAction)
      .handle("members", chatConversationMembers)
      .handle("invite", chatInviteMembers)
      .handle("kick", chatKickMember)
      .handle("openDm", chatOpenDm)
);

const ChatSearchLive = HttpApiBuilder.group(
  AvazalApi,
  "chatSearch",
  (handlers) => handlers.handle("search", chatSearch)
);

const ChatSavedLive = HttpApiBuilder.group(AvazalApi, "chatSaved", (handlers) =>
  handlers
    .handle("drafts", chatDrafts)
    .handle("saveDraft", chatSaveDraft)
    .handle("deleteDraft", chatDeleteDraft)
    .handle("later", chatLater)
    .handle("saveLater", chatSaveLater)
    .handle("deleteLater", chatDeleteLater)
    .handle("activityDone", chatActivityDone)
    .handle("markActivityDone", chatMarkActivityDone)
    .handle("undoActivityDone", chatUndoActivityDone)
    .handle("preferences", chatPreferences)
    .handle("setPreferences", chatSetPreferences)
);

const ChatSurfacesLive = HttpApiBuilder.group(
  AvazalApi,
  "chatSurfaces",
  (handlers) =>
    handlers
      .handle("files", chatWorkspaceFiles)
      .handle("huddles", chatHuddles)
      .handle("sent", chatSent)
      .handle("conversationFiles", chatConversationFiles)
      .handle("pins", chatPins)
      .handle("bookmarks", chatBookmarks)
      .handle("addBookmark", chatAddBookmark)
      .handle("editBookmark", chatEditBookmark)
      .handle("removeBookmark", chatRemoveBookmark)
      .handle("canvas", chatCanvas)
      .handle("tabTitles", chatTabTitles)
      .handle("tasks", chatTasks)
      .handle("createTask", chatCreateTask)
      .handle("updateTask", chatUpdateTask)
      .handle("taskComments", chatTaskComments)
      .handle("commentOnTask", chatCommentOnTask)
      .handle("taskView", chatTaskView)
      .handle("saveTaskView", chatSaveTaskView)
);

const ChatEventsLive = HttpApiBuilder.group(
  AvazalApi,
  "chatEvents",
  (handlers) =>
    handlers.handle("stream", streamChatEvents).handle("list", listChatEvents)
);

const ChatWebhooksLive = HttpApiBuilder.group(
  AvazalApi,
  "chatWebhooks",
  (handlers) =>
    handlers
      .handle("slackEvents", slackEvents)
      .handle("slackInteractivity", slackInteractivity)
);

const ChatWriteLive = HttpApiBuilder.group(AvazalApi, "chatWrite", (handlers) =>
  handlers
    .handle("mutateFeaturedWorkflows", chatMutateFeaturedWorkflows)
    .handle("send", chatSend)
    .handle("edit", chatEdit)
    .handle("remove", chatRemove)
    .handle("react", chatReact)
    .handle("unreact", chatUnreact)
    .handle("pin", chatPin)
    .handle("unpin", chatUnpin)
    .handle("link", chatLink)
    .handle("forward", chatForward)
    .handle("action", chatAction)
    .handle("schedule", chatSchedule)
    .handle("scheduled", chatScheduled)
    .handle("unschedule", chatUnschedule)
    .handle("upload", chatUpload)
    .handle("importFollowedThreads", chatImportFollowedThreads)
    .handle("importSidebarSections", chatImportSidebarSections)
    .handle("resetSidebarSections", chatResetSidebarSections)
    .handle("editSidebarSections", chatEditSidebarSections)
    .handle("importMessages", chatImportMessages)
    .handle("messageImportPlan", chatMessageImportPlan)
);

const RealtimeLive = HttpApiBuilder.group(AvazalApi, "realtime", (handlers) =>
  handlers
    .handle("heartbeat", realtimeHeartbeat)
    .handle("typing", realtimeTyping)
    .handle("read", realtimeRead)
);

const WebhooksLive = HttpApiBuilder.group(AvazalApi, "webhooks", (handlers) =>
  handlers.handle("gmail", gmailPush).handle("calendar", calendarPush)
);

const ApiLive = Layer.mergeAll(
  HttpApiBuilder.api(AvazalApi).pipe(
    Layer.provide(
      Layer.mergeAll(
        DocumentsApiLive,
        InboxLive,
        LabelsLive,
        DraftsLive,
        ComposeLive,
        OutboxLive,
        AttachmentsLive,
        ImagesLive,
        MailEventsLive,
        MailSettingsLive,
        SendingHealthLive,
        OrganizationLive,
        BillingLive,
        ChangeRequestsApiLive,
        SchedulingLive,
        ContactsLive,
        CalendarLive,
        RefsLive,
        LinkTitlesLive,
        ChatWorkspacesLive,
        ChatReadLive,
        ChatPeopleLive,
        ChatChannelsLive,
        ChatSearchLive,
        ChatSavedLive,
        ChatSurfacesLive,
        ChatEventsLive,
        ChatWriteLive,
        RealtimeLive,
        ChatWebhooksLive,
        WebhooksLive
      )
    ),
    Layer.provide(AuthenticationLive),
    Layer.provide(MembershipLive)
  ),
  HttpServer.layerContext,
  HttpApiBuilder.Router.Live,
  HttpApiBuilder.Middleware.layer
);

export const makeApiHandler = Effect.gen(function* () {
  const context = yield* Layer.build(ApiLive);
  return yield* Effect.gen(function* () {
    const app = yield* HttpApiBuilder.httpApp;
    const runtime =
      yield* Effect.runtime<HttpRouter.HttpRouter.DefaultServices>();
    return HttpApp.toWebHandlerRuntime(runtime)(errorEnvelope(app));
  }).pipe(Effect.provide(context));
});

export type ApiHandler = Effect.Effect.Success<typeof makeApiHandler>;
