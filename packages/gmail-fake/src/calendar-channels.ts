import {
  CALENDAR_PREFIX,
  type CalendarState,
  type Channel,
  notFound,
} from "./calendar-state";

const WATCH_TTL_MS = 7 * 86_400_000;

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

export const watch = async (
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

export const stop = async (state: CalendarState, request: Request) => {
  const body = (await request.json()) as { id: string; resourceId: string };
  const channel = state.channels.get(body.id);
  if (channel?.resourceId !== body.resourceId) {
    return notFound();
  }
  state.channels.delete(body.id);
  return new Response(null, { status: 204 });
};
