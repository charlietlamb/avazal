import {
  SidebarSectionType,
  type SlackSidebarSection,
} from "@avazal/schema/chat/sidebar/sections";
import { Duration, Effect, Option, Schema } from "effect";
import { ImportApi } from "../import/import-api";
import { snapshotTask } from "../import/sync/snapshot-sync";
import { collectPages } from "../transport/slack-pages";
import { SlackWeb } from "../transport/web-api";
import {
  type SlackSectionSettings,
  sidebarFilter,
} from "./slack-sidebar-filter";

const LIST = "users.channelSections.list";
const GET = "users.channelSections.get";
const MAX_SECTION_PAGES = 20;
const MAX_STAR_PAGES = 10;

const StarsPage = Schema.Struct({
  items: Schema.optionalWith(
    Schema.Array(Schema.Struct({ channel: Schema.optional(Schema.String) })),
    { default: () => [] }
  ),
  response_metadata: Schema.optional(
    Schema.Struct({ next_cursor: Schema.optional(Schema.String) })
  ),
});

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

const blankToNull = (value: string | undefined) =>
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
    const first = section.channel_ids_page?.channel_ids ?? [];
    const cursor = section.channel_ids_page?.cursor ?? "";
    if (cursor === "") {
      return first;
    }
    const web = yield* SlackWeb;
    const rest = yield* collectPages(
      Option.some(cursor),
      (next) =>
        Effect.map(
          web.call(
            teamId,
            GET,
            {
              channel_section_id: section.channel_section_id,
              cursor: Option.getOrElse(next, () => ""),
            },
            OneSection
          ),
          (result) => ({
            items: result.channel_section.channel_ids_page?.channel_ids ?? [],
            next: Option.fromNullable(
              result.channel_section.channel_ids_page?.cursor
            ).pipe(Option.filter((next) => next !== "")),
          })
        ),
      MAX_SECTION_PAGES
    );
    return [...new Set([...first, ...rest.items])];
  });

const starredIds = (teamId: string) =>
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const pages = yield* collectPages(
      Option.none(),
      (cursor) =>
        Effect.map(
          web.call(
            teamId,
            "stars.list",
            { limit: "1000", cursor: Option.getOrElse(cursor, () => "") },
            StarsPage
          ),
          (page) => ({
            items: page.items.flatMap((item) => item.channel ?? []),
            next: Option.fromNullable(page.response_metadata?.next_cursor).pipe(
              Option.filter((next) => next !== "")
            ),
          })
        ),
      MAX_STAR_PAGES
    );
    return [...new Set(pages.items)];
  }).pipe(
    Effect.tapError(() => Effect.logWarning("slack stars skipped")),
    Effect.orElseSucceed((): readonly string[] => [])
  );

const toSection = (
  section: WireSection,
  conversationIds: readonly string[],
  settings: SlackSectionSettings | undefined
): typeof SlackSidebarSection.Encoded => ({
  externalId: section.channel_section_id,
  type: Option.getOrElse(toType(section.type), () => "unknown" as const),
  name: blankToNull(section.name),
  emoji: blankToNull(section.emoji),
  conversationIds,
  ...settings,
});

const channelSections = (teamId: string) =>
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const list = yield* web.call(teamId, LIST, {}, SectionsList);
    const ordered = orderSections(list.channel_sections);
    const stars = ordered.some((section) => section.type === "stars")
      ? yield* starredIds(teamId)
      : [];
    const { settings, ...filter } = yield* sidebarFilter(teamId);
    const sections = yield* Effect.forEach(ordered, (section) =>
      Effect.map(remainingIds(teamId, section), (ids) =>
        toSection(
          section,
          section.type === "stars" ? [...new Set([...ids, ...stars])] : ids,
          settings.get(section.channel_section_id)
        )
      )
    );
    return {
      lastUpdated: Math.max(0, Math.floor(list.last_updated ?? 0)),
      sections,
      ...filter,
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
