import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { delegate, delegateWith } from "../delegate";
import { eventDetailItem, meetingItem } from "../events/item";
import { eventSources } from "../events/sources";
import { paginate } from "../page";
import { expectPrefix } from "../target";

const EVENT = "a cevt_ event id or the mdrf_ id of a reply draft";

export const PublicEventsLive = HttpApiBuilder.group(
  PublicApi,
  "events",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        paginate(
          "events.list",
          payload,
          {
            key: (event) => [event.start ?? "", event.id],
            order: ["asc", "asc"],
          },
          (api) =>
            Effect.forEach(
              payload.source === undefined
                ? Object.values(eventSources)
                : [eventSources[payload.source]],
              (source) => source.list(api, payload)
            ).pipe(Effect.map((lists) => lists.flat()))
        )
      )
      .handle("get", ({ payload }) =>
        Effect.flatMap(
          expectPrefix(payload.id, ["cevt", "mdrf"], EVENT),
          ({ prefix }) =>
            prefix === "cevt"
              ? delegateWith(
                  (api) =>
                    api.calendar.eventDetail({ path: { eventId: payload.id } }),
                  eventDetailItem
                )
              : delegateWith(
                  (api) =>
                    api.scheduling.meeting({
                      urlParams: { draftId: payload.id },
                    }),
                  (meeting) => meetingItem(payload.id, meeting)
                )
        )
      )
      .handle("update", ({ payload }) =>
        Effect.zipRight(
          expectPrefix(payload.id, ["cevt"], "a cevt_ event id"),
          delegateWith(
            (api) =>
              api.calendar
                .respondToEvent({
                  path: { eventId: payload.id },
                  payload: { response: payload.response },
                })
                .pipe(
                  Effect.zipRight(
                    api.calendar.eventDetail({ path: { eventId: payload.id } })
                  )
                ),
            eventDetailItem
          )
        )
      )
      .handle("create", ({ payload: { draft, attendees, force } }) =>
        Effect.zipRight(
          expectPrefix(draft, ["mdrf"], "the mdrf_ id of a reply draft"),
          delegateWith(
            (api) =>
              api.scheduling.confirm({
                payload: { draftId: draft, attendees, force: force ?? false },
              }),
            (meeting) => meetingItem(draft, meeting)
          )
        )
      )
      .handle("find_time", ({ payload }) =>
        delegate((api) => api.scheduling.suggest({ payload }))
      )
);
