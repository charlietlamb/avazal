import { CurrentMember } from "@avazal/schema/principal";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { delegate } from "../delegate";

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
    }))
  )
);

export const PublicSearchLive = HttpApiBuilder.group(
  PublicApi,
  "search",
  (handlers) =>
    handlers.handle("query", ({ payload }) =>
      delegate((api) => api.refs.search({ urlParams: payload }))
    )
);

export const PublicEventsLive = HttpApiBuilder.group(
  PublicApi,
  "events",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        delegate((api) =>
          api.calendar.listEvents({
            urlParams: { ...payload, timeZone: payload.timeZone ?? "UTC" },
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
    handlers.handle("list", () =>
      delegate((api) => api.calendar.listCalendars())
    )
);

export const PublicContactsLive = HttpApiBuilder.group(
  PublicApi,
  "contacts",
  (handlers) =>
    handlers
      .handle("list", () => delegate((api) => api.contacts.list()))
      .handle("search", ({ payload }) =>
        delegate((api) => api.contacts.search({ urlParams: payload }))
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
      .handle("list", () => delegate((api) => api.documents.list()))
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
