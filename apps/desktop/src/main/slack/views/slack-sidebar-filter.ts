import { SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS } from "@avazal/schema/chat/sidebar/sections";
import type {
  SlackConversationActivity,
  SlackSectionSort,
  SlackSidebarFilter,
  SlackSidebarPrefs,
} from "@avazal/schema/chat/sidebar/slack-sidebar";
import { compareTs, tsToDate } from "@avazal/slack/mapping/ts";
import { Effect, Option, Schema } from "effect";
import { tsOrEpoch } from "../message-ts";
import { collectPages } from "../transport/slack-pages";
import { SlackWeb } from "../transport/web-api";
import {
  mutedIn,
  NotificationPrefs,
  notificationSettings,
} from "./slack-notification-prefs";

const Prefs = Schema.Struct({
  prefs: Schema.Struct({
    sidebar_behavior: Schema.optional(Schema.String),
    hide_muted_channels_from_sidebar: Schema.optional(Schema.Boolean),
    boost_mentions: Schema.optional(Schema.Boolean),
    hide_agents_in_dm_list: Schema.optional(Schema.Boolean),
    channel_sections: Schema.optional(Schema.String),
    all_notifications_prefs: Schema.optional(NotificationPrefs),
  }),
});

const MAX_USER_PAGES = 10;

const UsersPage = Schema.Struct({
  members: Schema.optionalWith(
    Schema.Array(
      Schema.Struct({
        id: Schema.String,
        is_bot: Schema.optional(Schema.Boolean),
        agent_status: Schema.optional(Schema.String),
      })
    ),
    { default: () => [] }
  ),
  response_metadata: Schema.optional(
    Schema.Struct({ next_cursor: Schema.optional(Schema.String) })
  ),
});

const SectionPref = Schema.Struct({
  sort: Schema.optional(Schema.String),
  sidebar: Schema.optional(Schema.String),
  c: Schema.optional(Schema.String),
});

const decodeSectionPrefs = Schema.decodeUnknownOption(
  Schema.parseJson(Schema.Record({ key: Schema.String, value: SectionPref }))
);

const FILTERS: Readonly<Record<string, SlackSidebarFilter>> = {
  "": "all",
  hide_inactive_channels: "active",
  hide_read_channels: "unreads",
  hide_read_channels_unless_starred: "unreads",
  show_mentions_only: "mentions",
};

const PER_SECTION = "hide_read_channels_unless_starred";

const SECTION_FILTERS: Readonly<Record<string, SlackSidebarFilter>> = {
  all: "all",
  active: "active",
  hid: "unreads",
  mentions: "mentions",
};

const SECTION_SORTS: Readonly<Record<string, SlackSectionSort>> = {
  default: "alphabetical",
  recent: "recent",
  priority: "priority",
};

export interface SlackSectionSettings {
  readonly collapsed?: boolean;
  readonly filter?: SlackSidebarFilter;
  readonly sort?: SlackSectionSort;
}

const settingsOf = (
  raw: string | undefined,
  perSection: boolean
): ReadonlyMap<string, SlackSectionSettings> =>
  new Map(
    Object.entries(
      Option.getOrElse(decodeSectionPrefs(raw ?? "{}"), () => ({}))
    ).map(([sectionId, pref]) => {
      const filter = perSection
        ? SECTION_FILTERS[pref.sidebar ?? ""]
        : undefined;
      const sort = SECTION_SORTS[pref.sort ?? ""];
      return [
        sectionId,
        {
          ...(pref.c === "1" ? { collapsed: true } : {}),
          ...(filter === undefined ? {} : { filter }),
          ...(sort === undefined ? {} : { sort }),
        },
      ];
    })
  );

/* Only the web session sees agent_status; Slack keeps agent DMs in Direct messages and other bot DMs under Apps. */
const agentsOf = (teamId: string) =>
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const pages = yield* collectPages(
      Option.none(),
      (cursor) =>
        Effect.map(
          web.call(
            teamId,
            "users.list",
            { limit: "1000", cursor: Option.getOrElse(cursor, () => "") },
            UsersPage
          ),
          (page) => ({
            items: page.members.filter(
              (member) =>
                member.is_bot === true &&
                member.agent_status === "consistently_an_agent"
            ),
            next: Option.fromNullable(page.response_metadata?.next_cursor).pipe(
              Option.filter((next) => next !== "")
            ),
          })
        ),
      MAX_USER_PAGES
    );
    return pages.items.map((member) => member.id);
  }).pipe(
    Effect.tapError(() => Effect.logWarning("slack agents skipped")),
    Effect.orElseSucceed((): readonly string[] => [])
  );

const prefsOf = (teamId: string) =>
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const { prefs } = yield* web.call(teamId, "users.prefs.get", {}, Prefs);
    const agents = yield* agentsOf(teamId);
    return {
      prefs: Option.map(
        Option.fromNullable(FILTERS[prefs.sidebar_behavior ?? ""]),
        (filter): SlackSidebarPrefs => ({
          filter,
          hideMuted: prefs.hide_muted_channels_from_sidebar === true,
          boostMentions: prefs.boost_mentions !== false,
          ...(prefs.hide_agents_in_dm_list === true
            ? { agentsInApps: true }
            : {}),
          ...(agents.length > 0 ? { agents } : {}),
        })
      ),
      sections: settingsOf(
        prefs.channel_sections,
        prefs.sidebar_behavior === PER_SECTION
      ),
      muted: Option.map(
        Option.fromNullable(prefs.all_notifications_prefs),
        mutedIn
      ),
      notifications: Option.flatMap(
        Option.fromNullable(prefs.all_notifications_prefs),
        notificationSettings
      ),
    };
  });

const activityOf = (teamId: string) =>
  Effect.gen(function* () {
    const counts = yield* (yield* SlackWeb).counts(teamId);
    return [...counts]
      .map(([conversationId, count]) => ({
        conversationId,
        latest: tsOrEpoch(count.latest),
      }))
      .filter((entry) => compareTs(entry.latest, "0") > 0)
      .toSorted((left, right) => compareTs(right.latest, left.latest))
      .slice(0, SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS)
      .map((entry): typeof SlackConversationActivity.Encoded => ({
        conversationId: entry.conversationId,
        latestAt: tsToDate(entry.latest).toISOString(),
      }));
  });

const optionally = <A, E, R>(read: Effect.Effect<A, E, R>, part: string) =>
  read.pipe(
    Effect.tapError(() =>
      Effect.logWarning("slack sidebar filter part skipped").pipe(
        Effect.annotateLogs({ part })
      )
    ),
    Effect.option
  );

export const sidebarFilter = (teamId: string) =>
  Effect.gen(function* () {
    const [read, activity] = yield* Effect.all([
      optionally(prefsOf(teamId), "prefs"),
      optionally(activityOf(teamId), "activity"),
    ]);
    const prefs = Option.flatMap(read, (found) => found.prefs);
    const muted = Option.flatMap(read, (found) => found.muted);
    const notifications = Option.flatMap(read, (found) => found.notifications);
    const settings = Option.match(read, {
      onNone: () => new Map<string, SlackSectionSettings>(),
      onSome: (found) => found.sections,
    });
    return {
      settings,
      ...Option.match(prefs, {
        onNone: () => ({}),
        onSome: (found) => ({ prefs: found }),
      }),
      ...Option.match(muted, {
        onNone: () => ({}),
        onSome: (found) => ({
          muted: found.slice(0, SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS),
        }),
      }),
      ...Option.match(notifications, {
        onNone: () => ({}),
        onSome: (found) => ({
          notifications: {
            ...found,
            channels: found.channels.slice(
              0,
              SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS
            ),
          },
        }),
      }),
      ...Option.match(activity, {
        onNone: () => ({}),
        onSome: (found) => ({ activity: found }),
      }),
    };
  }).pipe(Effect.withSpan("SlackSidebarFilter.read"));
