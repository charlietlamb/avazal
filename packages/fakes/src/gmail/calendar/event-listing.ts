import { syncToken, syncTokenVersion } from "../mail/sync-tokens";
import { resource } from "./calendar-events";
import { type CalendarState, calendarError } from "./calendar-state";
import { byStart, overlaps } from "./free-busy";
import { occurrences } from "./recurrence";

const GONE = "Sync token is no longer valid, a full sync is required.";

export const listEvents = (
  state: CalendarState,
  calendarId: string,
  url: URL
) => {
  const params = url.searchParams;
  const expand = params.get("singleEvents") === "true";
  const token = params.get("syncToken");
  const since = token === null ? 0 : syncTokenVersion(state, token);
  if (since === undefined) {
    return calendarError(410, "fullSyncRequired", GONE);
  }
  const from =
    Date.parse(params.get("timeMin") ?? "") || Number.NEGATIVE_INFINITY;
  const to =
    Date.parse(params.get("timeMax") ?? "") || Number.POSITIVE_INFINITY;
  const showDeleted = token !== null || params.get("showDeleted") === "true";
  const pageToken = params.get("pageToken");
  const listing =
    pageToken === null
      ? {
          items: [...state.events.values()]
            .filter(
              (event) =>
                event.calendarId === calendarId &&
                event.version > since &&
                (showDeleted || event.status === "confirmed")
            )
            .flatMap((event) => occurrences(event, expand, to))
            .filter(
              (occurrence) => token !== null || overlaps(occurrence, from, to)
            )
            .sort(byStart),
          calendarId,
          offset: 0,
          upTo: state.version,
        }
      : state.listings.get(pageToken);
  if (listing === undefined || listing.calendarId !== calendarId) {
    return calendarError(400, "invalid", "Invalid page token value.");
  }
  if (pageToken !== null) {
    state.listings.delete(pageToken);
  }
  const { items, offset: start, upTo } = listing;
  const end = start + Math.min(Number(params.get("maxResults") ?? "250"), 2500);
  state.nextId += 1;
  const nextPageToken = `page-${state.nextId}`;
  if (end < items.length) {
    state.listings.set(nextPageToken, {
      calendarId,
      items,
      offset: end,
      upTo,
    });
  }
  const calendar = state.calendars.get(calendarId);
  return Response.json({
    kind: "calendar#events",
    summary: calendar?.summary,
    timeZone: calendar?.timeZone ?? "UTC",
    items: items.slice(start, end).map((item) => resource(state.owner, item)),
    ...(end < items.length
      ? { nextPageToken }
      : { nextSyncToken: syncToken(state, upTo) }),
  });
};
