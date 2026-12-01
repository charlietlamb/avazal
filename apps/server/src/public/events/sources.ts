import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { PublicEvent } from "@avazal/schema/public/events";
import { Effect } from "effect";
import type { InternalClient } from "../internal-api";
import { eventItem, huddleItem } from "./item";

export interface EventWindow {
  readonly account?: ChatWorkspaceId;
  readonly from: Date;
  readonly timeZone?: string;
  readonly to: Date;
}

interface EventSource {
  readonly list: (
    api: InternalClient,
    window: EventWindow
  ) => Effect.Effect<readonly PublicEvent[], unknown>;
}

const calendar: EventSource = {
  list: (api, { from, to, timeZone }) =>
    Effect.map(
      api.calendar.listEvents({
        urlParams: { from, to, timeZone: timeZone ?? "UTC" },
      }),
      (events) => events.map(eventItem)
    ),
};

const slack: EventSource = {
  list: (api, { account, from, to }) =>
    account === undefined
      ? Effect.succeed([])
      : Effect.map(
          api.chatSurfaces.huddles({ path: { workspaceId: account } }),
          ({ live, recent }) =>
            [
              ...live.map((huddle) => huddleItem(huddle, true)),
              ...recent.map((huddle) => huddleItem(huddle, false)),
            ].filter(({ start }) => {
              const at = new Date(start ?? 0);
              return at >= from && at < to;
            })
        ),
};

export const eventSources = { "google-calendar": calendar, slack } as const;
