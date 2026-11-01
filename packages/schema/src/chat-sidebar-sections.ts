import { Schema } from "effect";
import { ConversationId } from "./chat-ids";

export const SidebarSectionType = Schema.Literal(
  "stars",
  "standard",
  "channels",
  "direct_messages",
  "slack_connect",
  "recent_apps",
  "unknown"
);
export type SidebarSectionType = typeof SidebarSectionType.Type;

export const SidebarSectionId = Schema.TemplateLiteral(
  "chss_",
  Schema.String
).pipe(Schema.brand("SidebarSectionId"));
export type SidebarSectionId = typeof SidebarSectionId.Type;

export const SidebarSection = Schema.Struct({
  id: SidebarSectionId,
  type: SidebarSectionType,
  name: Schema.NullOr(Schema.String),
  emoji: Schema.NullOr(Schema.String),
  collapsed: Schema.Boolean,
  conversationIds: Schema.Array(ConversationId),
});
export type SidebarSection = typeof SidebarSection.Type;

const builtIn = (type: "channels" | "direct_messages"): SidebarSection => ({
  id: SidebarSectionId.make(`chss_${type}`),
  type,
  name: null,
  emoji: null,
  collapsed: false,
  conversationIds: [],
});

export const DEFAULT_SECTIONS: readonly SidebarSection[] = [
  builtIn("channels"),
  builtIn("direct_messages"),
];
