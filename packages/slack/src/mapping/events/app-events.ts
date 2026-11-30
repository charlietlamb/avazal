import type { AppEvent } from "@avazal/chat/ports/ingest-announcements";
import { ExternalId } from "@avazal/schema/chat/ids";
import { LinksShared } from "@avazal/schema/slack/links";
import { Option, Schema } from "effect";
import { UNFURL_DOMAIN } from "../../auth/scopes";
import type { EventCallback } from "../../schemas/events/events";
import { AppHomeOpenedEvent } from "../../schemas/events/inner-events";

const DirectMessageEvent = Schema.Struct({
  channel: ExternalId,
  channel_type: Schema.Literal("im"),
  user: ExternalId,
  ts: ExternalId,
  text: Schema.String,
  subtype: Schema.optional(Schema.Unknown),
  bot_id: Schema.optional(Schema.Unknown),
  thread_ts: Schema.optional(Schema.Unknown),
});

const decodeHomeOpened = Schema.decodeUnknownOption(AppHomeOpenedEvent);
const decodeLinksShared = Schema.decodeUnknownOption(LinksShared);
const decodeDirectMessage = Schema.decodeUnknownOption(DirectMessageEvent);

const isMemberWords = (event: typeof DirectMessageEvent.Type) =>
  event.subtype === undefined &&
  event.bot_id === undefined &&
  event.thread_ts === undefined &&
  event.text.trim() !== "";

const isAvazalDomain = (domain: string) =>
  domain === UNFURL_DOMAIN || domain.endsWith(`.${UNFURL_DOMAIN}`);

const homeOpened = (
  event: EventCallback["event"],
  teamId: ExternalId
): readonly AppEvent[] =>
  Option.match(decodeHomeOpened(event), {
    onNone: () => [],
    onSome: (opened) => [
      {
        _tag: "HomeOpened",
        workspaceExternalId: teamId,
        userExternalId: opened.user,
        tab: opened.tab,
      },
    ],
  });

const linksShared = (
  event: EventCallback["event"],
  teamId: ExternalId
): readonly AppEvent[] =>
  Option.match(decodeLinksShared(event), {
    onNone: () => [],
    onSome: (shared) => {
      const links = shared.links.filter((link) => isAvazalDomain(link.domain));
      return links.length === 0
        ? []
        : [
            {
              ...shared,
              _tag: "LinksShared",
              workspaceExternalId: teamId,
              links,
            },
          ];
    },
  });

const directMessaged = (
  event: EventCallback["event"],
  teamId: ExternalId
): readonly AppEvent[] =>
  Option.match(Option.filter(decodeDirectMessage(event), isMemberWords), {
    onNone: () => [],
    onSome: ({ channel, user, ts, text }) => [
      {
        _tag: "DirectMessaged",
        workspaceExternalId: teamId,
        userExternalId: user,
        channel,
        ts,
        text,
      },
    ],
  });

const APP_EVENTS: ReadonlyMap<
  string,
  (event: EventCallback["event"], teamId: ExternalId) => readonly AppEvent[]
> = new Map(
  Object.entries({
    app_home_opened: homeOpened,
    link_shared: linksShared,
    message: directMessaged,
  })
);

export const appEventsOf = (
  event: EventCallback["event"],
  teamId: ExternalId
): readonly AppEvent[] => APP_EVENTS.get(event.type)?.(event, teamId) ?? [];
