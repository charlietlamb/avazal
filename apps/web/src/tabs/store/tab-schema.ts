import { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { DocumentId } from "@avazal/schema/documents/documents";
import { Schema } from "effect";

export const ThreadTab = Schema.Struct({
  id: Schema.String,
  subject: Schema.String,
  from: Schema.String,
  fromEmail: Schema.String,
});
export type ThreadTab = typeof ThreadTab.Type;

export const Section = Schema.Literal(
  "drafts",
  "sent",
  "scheduled",
  "calendar"
);
export type Section = typeof Section.Type;

export const SectionTab = Schema.Struct({
  id: Section,
  kind: Schema.Literal("section"),
});
export type SectionTab = typeof SectionTab.Type;

export const ChatTabGlyph = Schema.Literal(
  "channel",
  "private",
  "person",
  "group"
);
export type ChatTabGlyph = typeof ChatTabGlyph.Type;

export const ChatTab = Schema.Struct({
  id: Schema.String,
  kind: Schema.Literal("chat"),
  conversationId: ConversationId,
  panel: Schema.optional(Schema.String),
  workspaceId: ChatWorkspaceId,
  title: Schema.String,
  glyph: ChatTabGlyph,
  image: Schema.NullOr(Schema.String),
});
export type ChatTab = typeof ChatTab.Type;

export const DocumentTab = Schema.Struct({
  id: DocumentId,
  kind: Schema.Literal("document"),
  title: Schema.String,
});
export type DocumentTab = typeof DocumentTab.Type;

export const HomeTab = Schema.Struct({
  id: Schema.Literal("home:chat", "home:mail", "home:files", "home:agents"),
  kind: Schema.Literal("home"),
});
export type HomeTab = typeof HomeTab.Type;

export const BlankTab = Schema.Struct({
  id: Schema.String,
  kind: Schema.Literal("blank"),
  mode: Schema.optional(Schema.Literal("run")),
});
export type BlankTab = typeof BlankTab.Type;

export const SettingsTab = Schema.Struct({
  id: Schema.Literal("settings"),
  kind: Schema.Literal("settings"),
  section: Schema.String,
});
export type SettingsTab = typeof SettingsTab.Type;

export const OpenTab = Schema.Union(
  SectionTab,
  SettingsTab,
  ChatTab,
  ThreadTab,
  HomeTab,
  DocumentTab,
  BlankTab
);
export type OpenTab = typeof OpenTab.Type;

export const OpenTabs = Schema.Array(OpenTab);

export const CHAT_HOME_TAB: HomeTab = { id: "home:chat", kind: "home" };
export const MAIL_HOME_TAB: HomeTab = { id: "home:mail", kind: "home" };
export const FILES_HOME_TAB: HomeTab = { id: "home:files", kind: "home" };
export const AGENTS_HOME_TAB: HomeTab = { id: "home:agents", kind: "home" };

export const sectionTab = (id: Section): SectionTab => ({
  id,
  kind: "section",
});

export const isSectionTab = (tab: OpenTab): tab is SectionTab =>
  "kind" in tab && tab.kind === "section";

export const isChatTab = (tab: OpenTab): tab is ChatTab =>
  "kind" in tab && tab.kind === "chat";

export const isHomeTab = (tab: OpenTab): tab is HomeTab =>
  "kind" in tab && tab.kind === "home";

export const isChatHomeTab = (tab: OpenTab): tab is HomeTab =>
  isHomeTab(tab) && tab.id === CHAT_HOME_TAB.id;

export const isMailHomeTab = (tab: OpenTab): tab is HomeTab =>
  isHomeTab(tab) && tab.id === MAIL_HOME_TAB.id;

export const isFilesHomeTab = (tab: OpenTab): tab is HomeTab =>
  isHomeTab(tab) && tab.id === FILES_HOME_TAB.id;

export const isAgentsHomeTab = (tab: OpenTab): tab is HomeTab =>
  isHomeTab(tab) && tab.id === AGENTS_HOME_TAB.id;

export const isDocumentTab = (tab: OpenTab): tab is DocumentTab =>
  "kind" in tab && tab.kind === "document";

export const isBlankTab = (tab: OpenTab): tab is BlankTab =>
  "kind" in tab && tab.kind === "blank";

export const isSettingsTab = (tab: OpenTab): tab is SettingsTab =>
  "kind" in tab && tab.kind === "settings";

export const settingsTab = (section: string): SettingsTab => ({
  id: "settings",
  kind: "settings",
  section,
});

export const blankTab = (): BlankTab => ({
  id: `blank:${crypto.randomUUID()}`,
  kind: "blank",
});

export const isThreadTab = (tab: OpenTab): tab is ThreadTab => !("kind" in tab);
