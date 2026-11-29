import { Schema } from "effect";
import { AgentPick } from "../../agents/runs/run";
import { ReactionSignals } from "../../assistant/home";
import {
  DEFAULT_REACTION_SIGNALS,
  DEFAULT_REACTION_TRIGGERS,
  ReactionTriggers,
  reactionsDisjoint,
  verbsDistinct,
} from "../../assistant/reactions";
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
export const SavedSource = Schema.Literal("avazal", "slack", "assistant");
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

export const ConversationWidth = Schema.Literal("wide", "centred");
export type ConversationWidth = typeof ConversationWidth.Type;

export const DefaultAgent = Schema.Union(AgentPick, Schema.Literal("avazal"));
export type DefaultAgent = typeof DefaultAgent.Type;

const fields = {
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
  sidebarFilter: SidebarFilter,
  sidebarSort: SidebarSort,
  showTabs: Schema.Boolean,
  conversationWidth: ConversationWidth,
  keybindings: Keybindings,
  singleKeyShortcuts: Schema.Boolean,
  homeChannel: Schema.NullOr(Schema.String),
  notices: NoticeSettings,
  reactionSignals: ReactionSignals,
  reactionTriggers: ReactionTriggers,
  defaultAgent: Schema.NullOr(DefaultAgent),
};

const reactionsApart = (prefs: {
  readonly reactionSignals?: ReactionSignals;
  readonly reactionTriggers?: ReactionTriggers;
}) => {
  const { reactionSignals: signals, reactionTriggers: triggers } = prefs;
  if (triggers !== undefined && !verbsDistinct(triggers)) {
    return "Each reaction trigger needs its own emoji.";
  }
  return (
    signals === undefined ||
    triggers === undefined ||
    reactionsDisjoint(signals, triggers) ||
    "A signal emoji can't also be a reaction trigger."
  );
};

export const ChatPreferences = Schema.Struct({
  desktopNotifications: Schema.optionalWith(fields.desktopNotifications, {
    default: () => true,
  }),
  notifyAbout: Schema.optionalWith(fields.notifyAbout, {
    default: () => "mentions",
  }),
  threadReplies: Schema.optionalWith(fields.threadReplies, {
    default: () => true,
  }),
  keywords: Schema.optionalWith(fields.keywords, { default: () => [] }),
  reminderTime: Schema.optionalWith(fields.reminderTime, {
    default: () => "09:00",
  }),
  showPreview: Schema.optionalWith(fields.showPreview, {
    default: () => true,
  }),
  density: Schema.optionalWith(fields.density, {
    default: () => "comfortable",
  }),
  names: Schema.optionalWith(fields.names, { default: () => "display" }),
  sort: Schema.optionalWith(fields.sort, { default: () => "alphabetical" }),
  dmsTab: Schema.optionalWith(fields.dmsTab, { default: () => false }),
  dmAvatars: Schema.optionalWith(fields.dmAvatars, { default: () => true }),
  hideMuted: Schema.optionalWith(fields.hideMuted, { default: () => false }),
  sidebarShow: Schema.optionalWith(fields.sidebarShow, {
    default: () => "all",
  }),
  sidebarFilter: Schema.optionalWith(fields.sidebarFilter, {
    default: () => "slack",
  }),
  sidebarSort: Schema.optionalWith(fields.sidebarSort, {
    default: () => "slack",
  }),
  showTabs: Schema.optionalWith(fields.showTabs, { default: () => true }),
  conversationWidth: Schema.optionalWith(fields.conversationWidth, {
    default: () => "wide",
  }),
  keybindings: Schema.optionalWith(fields.keybindings, {
    default: () => ({}),
  }),
  singleKeyShortcuts: Schema.optionalWith(fields.singleKeyShortcuts, {
    default: () => true,
  }),
  homeChannel: Schema.optionalWith(fields.homeChannel, {
    default: () => null,
  }),
  notices: Schema.optionalWith(fields.notices, {
    default: () => DEFAULT_NOTICE_SETTINGS,
  }),
  reactionSignals: Schema.optionalWith(fields.reactionSignals, {
    default: () => DEFAULT_REACTION_SIGNALS,
  }),
  reactionTriggers: Schema.optionalWith(fields.reactionTriggers, {
    default: () => DEFAULT_REACTION_TRIGGERS,
  }),
  defaultAgent: Schema.optionalWith(fields.defaultAgent, {
    default: () => null,
  }),
}).pipe(Schema.filter(reactionsApart));
export type ChatPreferences = typeof ChatPreferences.Type;

export const DEFAULT_CHAT_PREFERENCES: ChatPreferences = Schema.decodeSync(
  ChatPreferences
)({});

export const ChatPreferencesPatch = Schema.partial(Schema.Struct(fields)).pipe(
  Schema.filter(reactionsApart)
);
export type ChatPreferencesPatch = typeof ChatPreferencesPatch.Type;
