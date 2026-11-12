import type { EventTime } from "@avazal/schema/calendar/calendar";
import { CurrentMember } from "@avazal/schema/principal";
import { PublicApi } from "@avazal/schema/public/public-api";
import { MAX_SEARCH_RESULTS } from "@avazal/schema/refs/refs-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { delegate } from "../delegate";
import { paginate, paginateRanked, timeOf } from "../page";

const startOf = (time: EventTime) =>
  time._tag === "Timed" ? time.start.toISOString() : time.startDate;

export const PublicMeLive = HttpApiBuilder.group(PublicApi, "me", (handlers) =>
  handlers.handle("get", () =>
    Effect.map(CurrentMember, (member) => ({
      userId: member.userId,
      organizationId: member.organizationId,
      role: member.role,
      key: {
        id: member.agent?.agentId ?? "",
        name: member.agent?.name ?? "",
        scopes: member.agent?.scopes ?? [],
      },
      identity:
        member.agent?.identityId === undefined ||
        member.agent.identity === undefined
          ? null
          : { id: member.agent.identityId, ...member.agent.identity.persona },
    }))
  )
);

export const PublicSearchLive = HttpApiBuilder.group(
  PublicApi,
  "search",
  (handlers) =>
    handlers.handle("query", ({ payload }) =>
      paginateRanked("search.query", payload, (api) =>
        api.refs.search({
          urlParams: { q: payload.q, limit: MAX_SEARCH_RESULTS },
        })
      )
    )
);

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
            key: (event) => [startOf(event.time), event.id],
            order: ["asc", "asc"],
          },
          (api) =>
            api.calendar.listEvents({
              urlParams: {
                from: payload.from,
                to: payload.to,
                timeZone: payload.timeZone ?? "UTC",
              },
            })
        )
      )
      .handle("get", ({ payload }) =>
        delegate((api) => api.calendar.eventDetail({ path: payload }))
      )
      .handle("respond", ({ payload: { eventId, response } }) =>
        delegate((api) =>
          api.calendar.respondToEvent({
            path: { eventId },
            payload: { response },
          })
        )
      )
);

export const PublicCalendarsLive = HttpApiBuilder.group(
  PublicApi,
  "calendars",
  (handlers) =>
    handlers.handle("list", ({ payload }) =>
      paginate(
        "calendars.list",
        payload,
        {
          key: (calendar) => [
            calendar.primary ? 0 : 1,
            calendar.summary,
            calendar.id,
          ],
          order: ["asc", "asc", "asc"],
        },
        (api) => api.calendar.listCalendars()
      )
    )
);

export const PublicContactsLive = HttpApiBuilder.group(
  PublicApi,
  "contacts",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        paginate(
          "contacts.list",
          payload,
          {
            key: (contact) => [timeOf(contact.lastInteractionAt), contact.id],
            order: ["desc", "asc"],
          },
          (api) => api.contacts.list()
        )
      )
      .handle("search", ({ payload }) =>
        paginateRanked("contacts.search", payload, (api) =>
          api.contacts.search({ urlParams: { q: payload.q } })
        )
      )
      .handle("get", ({ payload }) =>
        delegate((api) => api.contacts.detail({ path: payload }))
      )
      .handle("update", ({ payload: { contactId, ...patch } }) =>
        delegate((api) =>
          api.contacts.update({ path: { contactId }, payload: patch })
        )
      )
);

export const PublicDocumentsLive = HttpApiBuilder.group(
  PublicApi,
  "documents",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        paginate(
          "documents.list",
          payload,
          {
            key: (node) => [node.updatedAt, node.id],
            order: ["desc", "asc"],
          },
          (api) =>
            api.documents
              .list()
              .pipe(Effect.map((documents) => documents.nodes))
        )
      )
      .handle("get", ({ payload }) =>
        delegate((api) => api.documents.read({ path: payload }))
      )
      .handle("create", ({ payload }) =>
        delegate((api) => api.documents.create({ payload }))
      )
      .handle("update", ({ payload: { id, ...save } }) =>
        delegate((api) => api.documents.save({ path: { id }, payload: save }))
      )
);
