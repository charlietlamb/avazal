import { SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS } from "@avazal/schema/chat-sidebar-sections";
import type {
  SlackConversationActivity,
  SlackSidebarFilter,
  SlackSidebarPrefs,
} from "@avazal/schema/chat-slack-sidebar";
import { Effect, Option, Schema } from "effect";
import { tsValue } from "./message-ts";
import { SlackWeb } from "./web-api";

const Prefs = Schema.Struct({
  prefs: Schema.Struct({
    sidebar_behavior: Schema.optional(Schema.String),
    hide_muted_channels_from_sidebar: Schema.optional(Schema.Boolean),
  }),
});

const FILTERS: Readonly<Record<string, SlackSidebarFilter>> = {
  "": "all",
  hide_inactive_channels: "active",
  hide_read_channels: "unreads",
  show_mentions_only: "mentions",
};

const prefsOf = (teamId: string) =>
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const { prefs } = yield* web.call(teamId, "users.prefs.get", {}, Prefs);
    return Option.map(
      Option.fromNullable(FILTERS[prefs.sidebar_behavior ?? ""]),
      (filter): SlackSidebarPrefs => ({
        filter,
        hideMuted: prefs.hide_muted_channels_from_sidebar === true,
      })
    );
  });

const activityOf = (teamId: string) =>
  Effect.gen(function* () {
    const counts = yield* (yield* SlackWeb).counts(teamId);
    return [...counts]
      .map(([conversationId, count]) => ({
        conversationId,
        seconds: tsValue(count.latest),
      }))
      .filter((entry) => entry.seconds > 0)
      .toSorted((left, right) => right.seconds - left.seconds)
      .slice(0, SIDEBAR_SNAPSHOT_MAX_CONVERSATIONS)
      .map((entry): typeof SlackConversationActivity.Encoded => ({
        conversationId: entry.conversationId,
        latestAt: new Date(entry.seconds * 1000).toISOString(),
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
    const [prefs, activity] = yield* Effect.all([
      optionally(prefsOf(teamId), "prefs").pipe(Effect.map(Option.flatten)),
      optionally(activityOf(teamId), "activity"),
    ]);
    return {
      ...Option.match(prefs, {
        onNone: () => ({}),
        onSome: (found) => ({ prefs: found }),
      }),
      ...Option.match(activity, {
        onNone: () => ({}),
        onSome: (found) => ({ activity: found }),
      }),
    };
  }).pipe(Effect.withSpan("SlackSidebarFilter.read"));
