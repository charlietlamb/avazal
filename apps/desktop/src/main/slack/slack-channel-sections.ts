import {
  SidebarSectionType,
  type SlackSidebarSection,
} from "@avazal/schema/chat-sidebar-sections";
import { Duration, Effect, Option, Schema } from "effect";
import { ImportApi } from "./import-api";
import { snapshotTask } from "./snapshot-sync";
import { SlackWeb } from "./web-api";

const LIST = "users.channelSections.list";
const GET = "users.channelSections.get";
const MAX_SECTION_PAGES = 20;

const IdsPage = Schema.Struct({
  channel_ids: Schema.optionalWith(Schema.Array(Schema.String), {
    default: () => [],
  }),
  cursor: Schema.optional(Schema.String),
});

const WireSection = Schema.Struct({
  channel_section_id: Schema.String,
  type: Schema.String,
  name: Schema.optional(Schema.String),
  emoji: Schema.optional(Schema.String),
  next_channel_section_id: Schema.optional(Schema.NullOr(Schema.String)),
  is_redacted: Schema.optional(Schema.Boolean),
  channel_ids_page: Schema.optional(IdsPage),
});
type WireSection = typeof WireSection.Type;

const SectionsList = Schema.Struct({
  channel_sections: Schema.Array(WireSection),
  last_updated: Schema.optional(Schema.Number),
});

const OneSection = Schema.Struct({ channel_section: WireSection });

const toType = Schema.decodeUnknownOption(SidebarSectionType);

const present = (value: string | undefined) =>
  value === undefined || value === "" ? null : value;

const orderSections = (
  sections: readonly WireSection[]
): readonly WireSection[] => {
  const byId = new Map(
    sections.map((section) => [section.channel_section_id, section])
  );
  const pointed = new Set(
    sections.flatMap((section) => section.next_channel_section_id ?? [])
  );
  const ordered: WireSection[] = [];
  let current = sections.find(
    (section) => !pointed.has(section.channel_section_id)
  );
  while (current !== undefined && !ordered.includes(current)) {
    ordered.push(current);
    current = byId.get(current.next_channel_section_id ?? "");
  }
  return [
    ...ordered,
    ...sections.filter((section) => !ordered.includes(section)),
  ].filter((section) => section.is_redacted !== true);
};

const remainingIds = (teamId: string, section: WireSection) =>
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const ids = [...(section.channel_ids_page?.channel_ids ?? [])];
    let cursor = section.channel_ids_page?.cursor ?? "";
    for (let page = 0; cursor && page < MAX_SECTION_PAGES; page++) {
      const next = yield* web.call(
        teamId,
        GET,
        { channel_section_id: section.channel_section_id, cursor },
        OneSection
      );
      const fresh = (
        next.channel_section.channel_ids_page?.channel_ids ?? []
      ).filter((id) => !ids.includes(id));
      if (fresh.length === 0) {
        break;
      }
      ids.push(...fresh);
      cursor = next.channel_section.channel_ids_page?.cursor ?? "";
    }
    return ids;
  });

const toSection = (
  section: WireSection,
  conversationIds: readonly string[]
): typeof SlackSidebarSection.Encoded => ({
  externalId: section.channel_section_id,
  type: Option.getOrElse(toType(section.type), () => "unknown" as const),
  name: present(section.name),
  emoji: present(section.emoji),
  conversationIds,
});

const channelSections = (teamId: string) =>
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const list = yield* web.call(teamId, LIST, {}, SectionsList);
    const sections = yield* Effect.forEach(
      orderSections(list.channel_sections),
      (section) =>
        Effect.map(remainingIds(teamId, section), (ids) =>
          toSection(section, ids)
        )
    );
    return {
      lastUpdated: Math.max(0, Math.floor(list.last_updated ?? 0)),
      sections,
    };
  }).pipe(Effect.withSpan("SlackChannelSections.read"));

export const channelSectionsTask = snapshotTask({
  name: "channelSections",
  every: Duration.minutes(15),
  read: channelSections,
  push: (workspaceId, memberId, sidebar) =>
    Effect.flatMap(ImportApi, (api) =>
      api.importSidebar(workspaceId, { memberId, ...sidebar })
    ),
});
