import { Schema } from "effect";
import { Member } from "../chat";
import { ChatWorkspaceId, ConversationId, ExternalId } from "../ids";
import {
  DEFAULT_NOTICE_SETTINGS,
  NoticeSettings,
} from "../notices/notice-settings";
import { ChatMessage } from "./message";
import { RichText } from "./rich-text";
import { UploadedFile } from "./uploaded-file";

/* Slack-owned saved items and drafts are written back through the desktop app. */
export const SavedSource = Schema.Literal("avazal", "slack");
export type SavedSource = typeof SavedSource.Type;

export const DraftKey = Schema.Struct({
  conversationId: ConversationId,
  threadRootId: Schema.NullOr(ExternalId),
});
export type DraftKey = typeof DraftKey.Type;

const DraftFiles = Schema.optionalWith(Schema.Array(UploadedFile), {
  default: () => [],
});

export const ChatDraft = Schema.Struct({
  ...DraftKey.fields,
  content: RichText,
  files: DraftFiles,
  source: SavedSource,
  updatedAt: Schema.Date,
});
export type ChatDraft = typeof ChatDraft.Type;

export const DraftsPage = Schema.Struct({
  drafts: Schema.Array(ChatDraft),
});
export type DraftsPage = typeof DraftsPage.Type;

export const SaveDraftRequest = Schema.Struct({
  ...DraftKey.fields,
  content: RichText,
  files: DraftFiles,
  source: Schema.optional(SavedSource),
});
export type SaveDraftRequest = typeof SaveDraftRequest.Type;

export const LaterState = Schema.Literal(
  "in_progress",
  "archived",
  "completed"
);
export type LaterState = typeof LaterState.Type;

export const LaterKey = Schema.Struct({
  conversationId: ConversationId,
  messageId: ExternalId,
});
export type LaterKey = typeof LaterKey.Type;

export const ActivityDoneKey = Schema.Struct({
  conversationId: ConversationId,
  messageId: ExternalId,
});
export type ActivityDoneKey = typeof ActivityDoneKey.Type;

export const ActivityDone = Schema.Struct({
  ...ActivityDoneKey.fields,
  doneAt: Schema.Date,
});
export type ActivityDone = typeof ActivityDone.Type;

export const ActivityDonePage = Schema.Struct({
  items: Schema.Array(ActivityDone),
});
export type ActivityDonePage = typeof ActivityDonePage.Type;

export type DoneIndex = ReadonlyMap<string, Date>;

interface DoneRef {
  readonly conversationId: string;
  readonly messageId: string;
}

export const activityDoneId = (key: DoneRef) =>
  `${key.conversationId}:${key.messageId}`;

export const doneIndex = (items: readonly ActivityDone[]): DoneIndex =>
  new Map(items.map((item) => [activityDoneId(item), item.doneAt]));

export const isActivityDone = (done: DoneIndex, key: DoneRef, at: Date) => {
  const doneAt = done.get(activityDoneId(key));
  return doneAt !== undefined && at.getTime() <= doneAt.getTime();
};

export const LaterItem = Schema.Struct({
  ...LaterKey.fields,
  state: LaterState,
  source: SavedSource,
  remindAt: Schema.NullOr(Schema.Date),
  savedAt: Schema.Date,
  message: Schema.NullOr(ChatMessage),
});
export type LaterItem = typeof LaterItem.Type;

export const LaterCounts = Schema.Struct({
  in_progress: Schema.NonNegativeInt,
  archived: Schema.NonNegativeInt,
  completed: Schema.NonNegativeInt,
});
export type LaterCounts = typeof LaterCounts.Type;

export const LaterPage = Schema.Struct({
  items: Schema.Array(LaterItem),
  counts: LaterCounts,
  members: Schema.Array(Member),
});
export type LaterPage = typeof LaterPage.Type;

export const LaterQuery = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  state: Schema.optionalWith(LaterState, { default: () => "in_progress" }),
});

export const SaveLaterRequest = Schema.Struct({
  ...LaterKey.fields,
  source: Schema.optional(SavedSource),
  state: Schema.optional(LaterState),
  remindAt: Schema.optional(Schema.NullOr(Schema.Date)),
});
export type SaveLaterRequest = typeof SaveLaterRequest.Type;

export const NotifyAbout = Schema.Literal("all", "mentions", "nothing");
export type NotifyAbout = typeof NotifyAbout.Type;

export const ThemePreference = Schema.Literal("light", "dark", "system");
export type ThemePreference = typeof ThemePreference.Type;

export const SidebarShow = Schema.Literal("all", "unreads", "active");
export type SidebarShow = typeof SidebarShow.Type;

export const SidebarFilter = Schema.Literal("slack", ...SidebarShow.literals);
export type SidebarFilter = typeof SidebarFilter.Type;

export const SidebarSort = Schema.Literal("slack", "alphabetical", "recent");
export type SidebarSort = typeof SidebarSort.Type;

export const ClockTime = Schema.String.pipe(
  Schema.pattern(/^([01]\d|2[0-3]):[0-5]\d$/)
);

export const Keybindings = Schema.Record({
  key: Schema.String,
  value: Schema.Array(Schema.String),
});
export type Keybindings = typeof Keybindings.Type;

const preferenceFields = {
  desktopNotifications: Schema.Boolean,
  notifyAbout: NotifyAbout,
  threadReplies: Schema.Boolean,
  keywords: Schema.Array(Schema.String),
  reminderTime: ClockTime,
  showPreview: Schema.Boolean,
  density: Schema.Literal("comfortable", "compact"),
  names: Schema.Literal("display", "full"),
  sort: Schema.Literal("alphabetical", "recent"),
  dmsTab: Schema.Boolean,
  dmAvatars: Schema.Boolean,
  hideMuted: Schema.Boolean,
  sidebarShow: SidebarShow,
};

export const ConversationWidth = Schema.Literal("wide", "centred");
export type ConversationWidth = typeof ConversationWidth.Type;

export const ChatPreferences = Schema.Struct({
  ...preferenceFields,
  sidebarFilter: Schema.optionalWith(SidebarFilter, {
    default: () => "slack",
  }),
  sidebarSort: Schema.optionalWith(SidebarSort, {
    default: () => "slack",
  }),
  showTabs: Schema.optionalWith(Schema.Boolean, { default: () => true }),
  conversationWidth: Schema.optionalWith(ConversationWidth, {
    default: () => "wide",
  }),
  keybindings: Schema.optionalWith(Keybindings, { default: () => ({}) }),
  singleKeyShortcuts: Schema.optionalWith(Schema.Boolean, {
    default: () => true,
  }),
  homeChannel: Schema.optionalWith(Schema.NullOr(Schema.String), {
    default: () => null,
  }),
  notices: Schema.optionalWith(NoticeSettings, {
    default: () => DEFAULT_NOTICE_SETTINGS,
  }),
});
export type ChatPreferences = typeof ChatPreferences.Type;

export const DEFAULT_CHAT_PREFERENCES: ChatPreferences = {
  desktopNotifications: true,
  notifyAbout: "mentions",
  threadReplies: true,
  keywords: [],
  reminderTime: "09:00",
  showPreview: true,
  density: "comfortable",
  names: "display",
  sort: "alphabetical",
  dmsTab: false,
  dmAvatars: true,
  hideMuted: false,
  sidebarShow: "all",
  sidebarFilter: "slack",
  sidebarSort: "slack",
  showTabs: true,
  conversationWidth: "wide",
  keybindings: {},
  singleKeyShortcuts: true,
  homeChannel: null,
  notices: DEFAULT_NOTICE_SETTINGS,
};

export const ChatPreferencesPatch = Schema.partial(
  Schema.Struct({
    ...preferenceFields,
    sidebarFilter: SidebarFilter,
    sidebarSort: SidebarSort,
    showTabs: Schema.Boolean,
    conversationWidth: ConversationWidth,
    keybindings: Keybindings,
    singleKeyShortcuts: Schema.Boolean,
    homeChannel: Schema.NullOr(Schema.String),
    notices: NoticeSettings,
  })
);
export type ChatPreferencesPatch = typeof ChatPreferencesPatch.Type;
