import { Schema } from "effect";
import { PrefixedId } from "../../ids/prefixed-id";
import { ConversationId, ExternalId, SlackMemberId } from "../ids";
import {
  SlackConversationActivity,
  SlackNotificationSettings,
  SlackSectionSort,
  SlackSidebarFilter,
  SlackSidebarPrefs,
} from "./slack-sidebar";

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

export const SidebarSectionId = PrefixedId(
  "chss_",
  "SidebarSectionId",
  "Chat sidebar section"
);
export type SidebarSectionId = typeof SidebarSectionId.Type;

export const SidebarSection = Schema.Struct({
  id: SidebarSectionId,
  type: SidebarSectionType,
  name: Schema.NullOr(Schema.String),
  emoji: Schema.NullOr(Schema.String),
  collapsed: Schema.Boolean,
  conversationIds: Schema.Array(ConversationId),
  sort: Schema.optional(SlackSectionSort),
  filter: Schema.optional(SlackSidebarFilter),
});
export type SidebarSection = typeof SidebarSection.Type;

export const SHOWN_SECTION_TYPES: ReadonlySet<SidebarSectionType> = new Set([
  "stars",
  "standard",
  "slack_connect",
  "channels",
  "direct_messages",
  "recent_apps",
]);

export const isBuiltInSection = (type: SidebarSectionType) =>
  type !== "standard" && type !== "unknown";

const DEFAULT_SECTION_TYPES = [
  "channels",
  "slack_connect",
  "direct_messages",
] as const;

const builtIn = (
  type: (typeof DEFAULT_SECTION_TYPES)[number]
): SidebarSection => ({
  id: SidebarSectionId.make(`chss_${type}`),
  type,
  name: null,
  emoji: null,
  collapsed: false,
  conversationIds: [],
});

export const DEFAULT_SECTIONS: readonly SidebarSection[] =
  DEFAULT_SECTION_TYPES.map(builtIn);

export const missingDefaults = (
  types: ReadonlySet<SidebarSectionType>
): readonly SidebarSection[] =>
  DEFAULT_SECTIONS.filter((section) => !types.has(section.type));

const SIDEBAR_SNAPSHOT_MAX_SECTIONS = 200;
export const SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS = 5000;

export const SlackSidebarSection = Schema.Struct({
  externalId: ExternalId,
  type: SidebarSectionType,
  name: Schema.NullOr(Schema.String),
  emoji: Schema.NullOr(Schema.String),
  conversationIds: Schema.Array(ExternalId).pipe(
    Schema.maxItems(SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS)
  ),
  collapsed: Schema.optional(Schema.Boolean),
  sort: Schema.optional(SlackSectionSort),
  filter: Schema.optional(SlackSidebarFilter),
});
export type SlackSidebarSection = typeof SlackSidebarSection.Type;

export const SlackSidebarSnapshot = Schema.Struct({
  memberId: SlackMemberId,
  lastUpdated: Schema.NonNegativeInt,
  sections: Schema.Array(SlackSidebarSection).pipe(
    Schema.maxItems(SIDEBAR_SNAPSHOT_MAX_SECTIONS),
    Schema.filter(
      (sections) =>
        sections.reduce(
          (total, section) => total + section.conversationIds.length,
          0
        ) <= SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS ||
        `Expected at most ${SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS} conversations across all sections`
    )
  ),
  prefs: Schema.optional(SlackSidebarPrefs),
  muted: Schema.optional(
    Schema.Array(ExternalId).pipe(
      Schema.maxItems(SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS)
    )
  ),
  activity: Schema.optional(
    Schema.Array(SlackConversationActivity).pipe(
      Schema.maxItems(SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS)
    )
  ),
  notifications: Schema.optional(
    SlackNotificationSettings.pipe(
      Schema.filter(
        (settings) =>
          (settings.channels?.length ?? 0) <=
            SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS ||
          `Expected at most ${SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS} channel levels`
      )
    )
  ),
});
export type SlackSidebarSnapshot = typeof SlackSidebarSnapshot.Type;

export const SidebarImported = Schema.Struct({
  seeded: Schema.Boolean,
  sections: Schema.NonNegativeInt,
  placed: Schema.NonNegativeInt,
  skipped: Schema.NonNegativeInt,
});
export type SidebarImported = typeof SidebarImported.Type;
