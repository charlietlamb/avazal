import { syncToken, syncTokenVersion } from "./sync-tokens";

export type FakeEventTime =
  | { readonly dateTime: string; readonly timeZone?: string }
  | { readonly date: string };

interface FakeAttendee {
  readonly email: string;
  readonly organizer?: boolean;
  readonly responseStatus?: string;
  readonly self?: boolean;
}

export interface FakeEventInput {
  readonly attendees?: readonly FakeAttendee[];
  readonly description?: string;
  readonly end: FakeEventTime;
  readonly eventType?: string;
  readonly extendedProperties?: {
    readonly private?: Readonly<Record<string, string>>;
  };
  readonly hangoutLink?: string;
  readonly location?: string;
  readonly recurrence?: readonly string[];
  readonly start: FakeEventTime;
  readonly summary?: string;
  readonly transparency?: "opaque" | "transparent";
  readonly visibility?: "default" | "public" | "private" | "confidential";
}

export interface FakeEvent extends FakeEventInput {
  readonly calendarId: string;
  readonly etag: string;
  readonly id: string;
  readonly status: "confirmed" | "cancelled";
  readonly updated: string;
  readonly version: number;
}

export interface FakeCalendar {
  readonly id: string;
  readonly primary?: boolean;
  readonly summary: string;
  readonly timeZone?: string;
}

interface Channel {
  readonly address: string;
  readonly calendarId: string;
  readonly expiration: number;
  readonly id: string;
  messages: number;
  readonly resourceId: string;
  readonly token: string | undefined;
}

interface Listing {
  readonly calendarId: string;
  readonly items: readonly Occurrence[];
  readonly offset: number;
  readonly upTo: number;
}

export interface FakeInvite {
  readonly attendees: readonly string[];
  readonly eventId: string;
}

export interface CalendarState {
  readonly calendars: Map<string, FakeCalendar>;
  readonly channels: Map<string, Channel>;
  delivery: Promise<unknown>;
  epoch: number;
  readonly events: Map<string, FakeEvent>;
  readonly invites: FakeInvite[];
  readonly listings: Map<string, Listing>;
  nextId: number;
  readonly owner: string;
  version: number;
}

export const makeCalendarState = (owner: string): CalendarState => ({
  calendars: new Map([
    [owner, { id: owner, summary: owner, timeZone: "UTC", primary: true }],
  ]),
  channels: new Map(),
  delivery: Promise.resolve(),
  epoch: 0,
  events: new Map(),
  invites: [],
  listings: new Map(),
  nextId: 0,
  owner,
  version: 0,
});

const CALENDAR_PREFIX = "/calendar/v3";
const DAY_MS = 86_400_000;
const WATCH_TTL_MS = 7 * DAY_MS;
const MAX_INSTANCES = 400;
const GONE = "Sync token is no longer valid, a full sync is required.";
const RRULE = /^RRULE:(.*)$/;
const ISO_SEPARATORS = /[-:]/g;
const ISO_MILLIS = /\.\d{3}/;
const RRULE_UNTIL = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z)?$/;

const calendarError = (
  code: number,
  reason: string,
  message: string,
  extra: Record<string, string> = {}
) =>
  Response.json(
    {
      error: {
        code,
        message,
        errors: [{ domain: "global", reason, message, ...extra }],
      },
    },
    { status: code }
  );

const notFound = () => calendarError(404, "notFound", "Not Found");

const startMillis = (time: FakeEventTime) =>
  "date" in time
    ? Date.parse(`${time.date}T00:00:00Z`)
    : Date.parse(time.dateTime);

const shift = (time: FakeEventTime, offset: number): FakeEventTime => {
  if ("date" in time) {
    return {
      date: new Date(startMillis(time) + offset).toISOString().slice(0, 10),
    };
  }
  const shifted = new Date(Date.parse(time.dateTime) + offset)
    .toISOString()
    .replace(".000Z", "Z");
  return time.timeZone === undefined
    ? { dateTime: shifted }
    : { dateTime: shifted, timeZone: time.timeZone };
};

const instanceSuffix = (time: FakeEventTime) => {
  const iso = new Date(startMillis(time)).toISOString();
  const compact = iso.replace(ISO_SEPARATORS, "").replace(ISO_MILLIS, "");
  return "date" in time ? compact.slice(0, 8) : compact;
};

interface Occurrence {
  readonly end: FakeEventTime;
  readonly event: FakeEvent;
  readonly id: string;
  readonly recurring: boolean;
  readonly start: FakeEventTime;
}

const rule = (recurrence: readonly string[] | undefined, to: number) => {
  const line = recurrence
    ?.map((entry) => entry.match(RRULE)?.[1])
    .find(Boolean);
  if (line === undefined) {
    return;
  }
  const parts = new Map(
    line.split(";").map((part) => part.split("=") as [string, string])
  );
  const unit = parts.get("FREQ") === "DAILY" ? DAY_MS : 7 * DAY_MS;
  const until = parts.get("UNTIL");
  return {
    step: unit * Math.max(1, Number(parts.get("INTERVAL")) || 1),
    count: Number(
      parts.get("COUNT") ??
        (Number.isFinite(to) ? Number.POSITIVE_INFINITY : MAX_INSTANCES)
    ),
    until:
      until === undefined
        ? Number.POSITIVE_INFINITY
        : Date.parse(
            until.replace(
              RRULE_UNTIL,
              (_, y, m, d, hh = "23", mm = "59", ss = "59") =>
                `${y}-${m}-${d}T${hh}:${mm}:${ss}Z`
            )
          ),
  };
};

const occurrences = (
  event: FakeEvent,
  expand: boolean,
  to = Number.POSITIVE_INFINITY
): Occurrence[] => {
  const recurrence = rule(event.recurrence, to);
  if (!(expand && recurrence)) {
    return [
      {
        event,
        id: event.id,
        start: event.start,
        end: event.end,
        recurring: false,
      },
    ];
  }
  const first = startMillis(event.start);
  const found: Occurrence[] = [];
  for (let index = 0; index < recurrence.count; index += 1) {
    const offset = index * recurrence.step;
    if (first + offset > recurrence.until || first + offset >= to) {
      break;
    }
    const start = shift(event.start, offset);
    found.push({
      event,
      id: `${event.id}_${instanceSuffix(start)}`,
      start,
      end: shift(event.end, offset),
      recurring: true,
    });
  }
  return found;
};

const resource = (owner: string, occurrence: Occurrence) => {
  const { event } = occurrence;
  if (event.status === "cancelled") {
    return { id: occurrence.id, status: event.status };
  }
  return {
    kind: "calendar#event",
    id: occurrence.id,
    etag: event.etag,
    status: event.status,
    summary: event.summary,
    description: event.description,
    location: event.location,
    start: occurrence.start,
    end: occurrence.end,
    transparency: event.transparency,
    visibility: event.visibility,
    eventType: event.eventType ?? "default",
    attendees: event.attendees,
    organizer: { email: owner, self: true },
    hangoutLink: event.hangoutLink,
    extendedProperties: event.extendedProperties,
    ...(occurrence.recurring
      ? { recurringEventId: event.id, originalStartTime: occurrence.start }
      : { recurrence: event.recurrence }),
    iCalUID: `${event.id}@google.com`,
    updated: event.updated,
  };
};

const sendNotification = (
  channel: Channel,
  resourceState: string,
  messageNumber: number
) =>
  fetch(channel.address, {
    method: "POST",
    headers: {
      "X-Goog-Channel-ID": channel.id,
      "X-Goog-Channel-Expiration": new Date(channel.expiration).toUTCString(),
      "X-Goog-Resource-ID": channel.resourceId,
      "X-Goog-Resource-URI": `https://www.googleapis.com${CALENDAR_PREFIX}/calendars/${encodeURIComponent(channel.calendarId)}/events`,
      "X-Goog-Resource-State": resourceState,
      "X-Goog-Message-Number": String(messageNumber),
      ...(channel.token === undefined
        ? {}
        : { "X-Goog-Channel-Token": channel.token }),
    },
  }).catch(() => undefined);

const notifyChannel = (
  state: CalendarState,
  channel: Channel,
  resourceState: string
) => {
  channel.messages += 1;
  const messageNumber = channel.messages;
  state.delivery = state.delivery.then(() =>
    sendNotification(channel, resourceState, messageNumber)
  );
};

export const notifyCalendar = (
  state: CalendarState,
  calendarId: string,
  now: number
) => {
  for (const channel of state.channels.values()) {
    if (channel.calendarId === calendarId && channel.expiration > now) {
      notifyChannel(state, channel, "exists");
    }
  }
};

const store = (
  state: CalendarState,
  previous: Omit<FakeEvent, "etag" | "updated" | "version">,
  now: number
) => {
  state.version += 1;
  const event: FakeEvent = {
    ...previous,
    etag: `"${state.version}"`,
    updated: new Date(now).toISOString(),
    version: state.version,
  };
  state.events.set(event.id, event);
  notifyCalendar(state, event.calendarId, now);
  return event;
};

export const insertEvent = (
  state: CalendarState,
  calendarId: string,
  input: FakeEventInput,
  now: number,
  id?: string
) => {
  state.nextId += 1;
  return store(
    state,
    {
      ...input,
      calendarId,
      id: id ?? `evt${String(state.nextId).padStart(4, "0")}`,
      status: "confirmed",
    },
    now
  );
};

export const updateEvent = (
  state: CalendarState,
  eventId: string,
  changes: Partial<FakeEventInput> & { readonly status?: FakeEvent["status"] },
  now: number
) => {
  const event = state.events.get(eventId);
  return event === undefined
    ? undefined
    : store(state, { ...event, ...changes }, now);
};

const overlaps = (occurrence: Occurrence, from: number, to: number) =>
  startMillis(occurrence.end) > from && startMillis(occurrence.start) < to;

const byStart = (left: Occurrence, right: Occurrence) =>
  startMillis(left.start) - startMillis(right.start);

const listEvents = (state: CalendarState, calendarId: string, url: URL) => {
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

const busyRanges = (
  state: CalendarState,
  calendarId: string,
  from: number,
  to: number
) => {
  const ranges = [...state.events.values()]
    .filter(
      (event) =>
        event.calendarId === calendarId &&
        event.status === "confirmed" &&
        event.transparency !== "transparent"
    )
    .flatMap((event) => occurrences(event, true, to))
    .filter((occurrence) => overlaps(occurrence, from, to))
    .map((occurrence) => [
      Math.max(from, startMillis(occurrence.start)),
      Math.min(to, startMillis(occurrence.end)),
    ])
    .sort(([left = 0], [right = 0]) => left - right);
  const merged: number[][] = [];
  for (const [start = 0, end = 0] of ranges) {
    const last = merged.at(-1);
    if (last && start <= (last[1] ?? 0)) {
      last[1] = Math.max(last[1] ?? 0, end);
    } else {
      merged.push([start, end]);
    }
  }
  return merged.map(([start = 0, end = 0]) => ({
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
  }));
};

const freeBusy = async (state: CalendarState, request: Request) => {
  const body = (await request.json()) as {
    items?: readonly { id: string }[];
    timeMax: string;
    timeMin: string;
  };
  const from = Date.parse(body.timeMin);
  const to = Date.parse(body.timeMax);
  return Response.json({
    kind: "calendar#freeBusy",
    timeMin: new Date(from).toISOString(),
    timeMax: new Date(to).toISOString(),
    calendars: Object.fromEntries(
      (body.items ?? []).map(({ id }) => [
        id,
        state.calendars.has(id)
          ? { busy: busyRanges(state, id, from, to) }
          : { errors: [{ domain: "global", reason: "notFound" }], busy: [] },
      ])
    ),
  });
};

interface Incoming extends Partial<FakeEventInput> {
  readonly conferenceData?: { readonly createRequest?: unknown };
}

const meetLink = (body: Incoming, id: string) =>
  body.conferenceData?.createRequest === undefined
    ? {}
    : { hangoutLink: `https://meet.google.com/fake-${id}` };

const insert = async (
  state: CalendarState,
  calendarId: string,
  request: Request,
  now: number
) => {
  const {
    conferenceData: _,
    id,
    ...body
  } = (await request.json()) as Incoming & { readonly id?: string };
  if (body.start === undefined || body.end === undefined) {
    return calendarError(400, "required", "Missing end time.");
  }
  if (id !== undefined && state.events.has(id)) {
    return calendarError(
      409,
      "duplicate",
      "The requested identifier already exists."
    );
  }
  const event = insertEvent(
    state,
    calendarId,
    { ...body, start: body.start, end: body.end },
    now,
    id
  );
  const linked = updateEvent(
    state,
    event.id,
    meetLink(body as Incoming, event.id),
    now
  );
  return Response.json(
    resource(state.owner, occurrences(linked ?? event, false)[0] as Occurrence)
  );
};

const remove = (
  state: CalendarState,
  event: FakeEvent,
  request: Request,
  now: number
) => {
  if (event.status === "cancelled") {
    return calendarError(410, "deleted", "Resource has been deleted");
  }
  const expected = request.headers.get("if-match");
  if (expected !== null && expected !== event.etag) {
    return calendarError(412, "conditionNotMet", "Precondition Failed");
  }
  updateEvent(state, event.id, { status: "cancelled" }, now);
  return new Response(null, { status: 204 });
};

const patch = async (
  state: CalendarState,
  event: FakeEvent,
  request: Request,
  url: URL,
  now: number
) => {
  const expected = request.headers.get("if-match");
  if (expected !== null && expected !== event.etag) {
    return calendarError(412, "conditionNotMet", "Precondition Failed", {
      locationType: "header",
      location: "If-Match",
    });
  }
  const { conferenceData, ...changes } = (await request.json()) as Incoming;
  const updated =
    updateEvent(
      state,
      event.id,
      { ...changes, ...meetLink({ conferenceData }, event.id) },
      now
    ) ?? event;
  if (url.searchParams.get("sendUpdates") === "all") {
    state.invites.push({
      eventId: event.id,
      attendees: (updated.attendees ?? []).map(({ email }) => email),
    });
  }
  return Response.json(
    resource(state.owner, occurrences(updated, false)[0] as Occurrence)
  );
};

const watch = async (
  state: CalendarState,
  calendarId: string,
  request: Request,
  now: number
) => {
  const body = (await request.json()) as {
    address: string;
    expiration?: string;
    id: string;
    token?: string;
  };
  state.nextId += 1;
  const channel: Channel = {
    id: body.id,
    address: body.address,
    calendarId,
    token: body.token,
    resourceId: `rsrc${state.nextId}`,
    expiration: Number(body.expiration ?? now + WATCH_TTL_MS),
    messages: 0,
  };
  state.channels.set(channel.id, channel);
  notifyChannel(state, channel, "sync");
  return Response.json({
    kind: "api#channel",
    id: channel.id,
    resourceId: channel.resourceId,
    resourceUri: `https://www.googleapis.com${CALENDAR_PREFIX}/calendars/${encodeURIComponent(calendarId)}/events`,
    token: channel.token,
    expiration: String(channel.expiration),
  });
};

const stop = async (state: CalendarState, request: Request) => {
  const body = (await request.json()) as { id: string; resourceId: string };
  const channel = state.channels.get(body.id);
  if (channel?.resourceId !== body.resourceId) {
    return notFound();
  }
  state.channels.delete(body.id);
  return new Response(null, { status: 204 });
};

const calendarList = (state: CalendarState) =>
  Response.json({
    kind: "calendar#calendarList",
    items: [...state.calendars.values()].map((calendar) => ({
      kind: "calendar#calendarListEntry",
      id: calendar.id,
      summary: calendar.summary,
      timeZone: calendar.timeZone ?? "UTC",
      accessRole: "owner",
      ...(calendar.primary ? { primary: true } : {}),
      selected: true,
    })),
  });

const EVENTS = /^\/calendars\/([^/]+)\/events(?:\/([^/]+))?$/;

export const isCalendarPath = (path: string) =>
  path.startsWith(CALENDAR_PREFIX);

export const handleCalendar = (
  state: CalendarState,
  request: Request,
  url: URL,
  now: number
): Response | Promise<Response> => {
  const path = url.pathname.slice(CALENDAR_PREFIX.length);
  const { method } = request;
  if (method === "GET" && path === "/users/me/calendarList") {
    return calendarList(state);
  }
  if (method === "POST" && path === "/freeBusy") {
    return freeBusy(state, request);
  }
  if (method === "POST" && path === "/channels/stop") {
    return stop(state, request);
  }
  const match = path.match(EVENTS);
  const calendarId = decodeURIComponent(match?.[1] ?? "");
  if (!(match && state.calendars.has(calendarId))) {
    return notFound();
  }
  const eventId = match[2];
  if (eventId === undefined) {
    if (method === "GET") {
      return listEvents(state, calendarId, url);
    }
    return method === "POST"
      ? insert(state, calendarId, request, now)
      : notFound();
  }
  if (eventId === "watch" && method === "POST") {
    return watch(state, calendarId, request, now);
  }
  const event = state.events.get(eventId);
  if (event?.calendarId !== calendarId) {
    return notFound();
  }
  if (method === "GET") {
    return Response.json(
      resource(state.owner, occurrences(event, false)[0] as Occurrence)
    );
  }
  if (method === "PATCH") {
    return patch(state, event, request, url, now);
  }
  if (method === "DELETE") {
    return remove(state, event, request, now);
  }
  return notFound();
};
