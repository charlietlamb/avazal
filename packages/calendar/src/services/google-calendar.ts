import { RateLimited, Transient } from "@avazal/google-sync/errors";
import {
  authorizedClient,
  decodeGoogleJson,
  logGoogleFailure,
  retryAfter,
} from "@avazal/google-sync/google-api";
import {
  errorReasons,
  isRateLimited,
} from "@avazal/google-sync/google-failure";
import type { MailAccountId } from "@avazal/mail/account";
import { MailTokens } from "@avazal/mail/mail-tokens";
import {
  HttpClient,
  HttpClientRequest,
  type HttpClientResponse,
} from "@effect/platform";
import {
  Chunk,
  Config,
  Context,
  Duration,
  Effect,
  identity,
  Layer,
  Option,
  Schema,
  Stream,
} from "effect";
import { GoogleEvent } from "../domain/calendar-event";
import {
  type CalendarError,
  CalendarProvider,
  EventChanged,
  type EventsQuery,
  SyncTokenExpired,
} from "../ports/calendar-provider";

const CALENDAR_PATH = "/calendar/v3";
const PAGE_SIZE = 250;
const DEFAULT_RETRY_AFTER = Duration.seconds(30);

export interface CalendarConfigShape {
  readonly apiUrl: string;
  readonly requestTimeout: Duration.Duration;
  readonly webhookUrl: Option.Option<string>;
}

export class CalendarConfig extends Context.Tag(
  "@avazal/calendar/CalendarConfig"
)<CalendarConfig, CalendarConfigShape>() {}

export const CalendarConfigLive = Layer.effect(
  CalendarConfig,
  Config.all({
    apiUrl: Config.string("GOOGLE_CALENDAR_API_URL").pipe(
      Config.withDefault("https://www.googleapis.com")
    ),
    requestTimeout: Config.duration("GOOGLE_CALENDAR_REQUEST_TIMEOUT").pipe(
      Config.withDefault(Duration.seconds(30))
    ),
    webhookUrl: Config.option(Config.string("GOOGLE_CALENDAR_WEBHOOK_URL")),
  })
);

export const CalendarList = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      summary: Schema.optional(Schema.String),
      summaryOverride: Schema.optional(Schema.String),
      timeZone: Schema.optional(Schema.String),
      primary: Schema.optional(Schema.Boolean),
      selected: Schema.optional(Schema.Boolean),
      backgroundColor: Schema.optional(Schema.String),
    })
  ),
  nextPageToken: Schema.optional(Schema.String),
});

export const EventsList = Schema.Struct({
  items: Schema.Array(GoogleEvent),
  nextPageToken: Schema.optional(Schema.String),
  nextSyncToken: Schema.optional(Schema.String),
});

const FreeBusy = Schema.Struct({
  calendars: Schema.Record({
    key: Schema.String,
    value: Schema.Struct({
      busy: Schema.optionalWith(
        Schema.Array(Schema.Struct({ start: Schema.Date, end: Schema.Date })),
        { default: () => [] }
      ),
      errors: Schema.optionalWith(Schema.Array(Schema.Unknown), {
        default: () => [],
      }),
    }),
  }),
});

const Channel = Schema.Struct({
  id: Schema.String,
  resourceId: Schema.String,
  expiration: Schema.NumberFromString,
});

const Written = Schema.Struct({ id: Schema.String, etag: Schema.String });

const GONE = new Set([404, 410]);
const ETAG_MISMATCH = 412;
const UNREADABLE = "calendar response unreadable";

const queryParams = (query: EventsQuery, pageToken: Option.Option<string>) => ({
  maxResults: String(PAGE_SIZE),
  singleEvents: "true",
  ...(query._tag === "Window"
    ? {
        timeMin: query.timeMin.toISOString(),
        timeMax: query.timeMax.toISOString(),
      }
    : { syncToken: query.syncToken }),
  ...Option.match(pageToken, {
    onNone: () => ({}),
    onSome: (token) => ({ pageToken: token }),
  }),
});

export const makeGoogleCalendar = Effect.gen(function* () {
  const config = yield* CalendarConfig;
  const http = yield* HttpClient.HttpClient;
  const tokens = yield* MailTokens;
  const api = `${config.apiUrl}${CALENDAR_PATH}`;

  const client = authorizedClient(
    http,
    tokens,
    "calendar",
    config.requestTimeout
  );
  const authorized = (
    accountId: string,
    request: HttpClientRequest.HttpClientRequest
  ) => client(accountId as MailAccountId, request);

  const read = <A, I>(
    schema: Schema.Schema<A, I>,
    response: HttpClientResponse.HttpClientResponse
  ) =>
    Effect.gen(function* () {
      if (response.status === 429 || response.status === 403) {
        const reasons = errorReasons(
          yield* Effect.orElseSucceed(response.text, () => "")
        );
        if (!isRateLimited(response.status, reasons)) {
          return yield* new Transient({
            reason: `calendar responded ${response.status} ${reasons.join(" | ") || "forbidden"}`,
          });
        }
        return yield* new RateLimited({
          retryAfter: yield* retryAfter(
            response.headers["retry-after"],
            DEFAULT_RETRY_AFTER
          ),
        });
      }
      if (response.status >= 300) {
        return yield* new Transient({
          reason: `calendar responded ${response.status}`,
        });
      }
      const body = yield* response.text.pipe(
        Effect.tapError(logGoogleFailure(UNREADABLE)),
        Effect.mapError(() => new Transient({ reason: UNREADABLE }))
      );
      return yield* decodeGoogleJson(schema, body, UNREADABLE);
    });

  const eventsUrl = (calendarId: string) =>
    `${api}/calendars/${encodeURIComponent(calendarId)}/events`;
  const eventUrl = (calendarId: string, eventId: string) =>
    `${eventsUrl(calendarId)}/${encodeURIComponent(eventId)}`;

  const unlessChanged =
    <A>(
      eventId: string,
      onResponse: (
        response: HttpClientResponse.HttpClientResponse
      ) => Effect.Effect<A, CalendarError>
    ) =>
    (
      response: HttpClientResponse.HttpClientResponse
    ): Effect.Effect<A, CalendarError | EventChanged> =>
      response.status === ETAG_MISMATCH
        ? Effect.fail(new EventChanged({ eventId }))
        : onResponse(response);

  const fetchEvent = (accountId: string, calendarId: string, eventId: string) =>
    authorized(
      accountId,
      HttpClientRequest.get(eventUrl(calendarId, eventId))
    ).pipe(
      Effect.flatMap((response) =>
        GONE.has(response.status)
          ? Effect.succeedNone
          : Effect.asSome(read(GoogleEvent, response))
      )
    );

  return CalendarProvider.of({
    insertEvent: (accountId, calendarId, event) =>
      Effect.gen(function* () {
        const response = yield* authorized(
          accountId,
          HttpClientRequest.post(eventsUrl(calendarId)).pipe(
            HttpClientRequest.bodyUnsafeJson({
              id: event.id,
              summary: event.summary,
              transparency: event.transparency,
              start: { dateTime: event.start.toISOString() },
              end: { dateTime: event.end.toISOString() },
              extendedProperties: { private: { avazalHoldId: event.holdId } },
            })
          )
        );
        if (response.status !== 409) {
          return yield* read(Written, response);
        }
        return yield* read(
          Written,
          yield* authorized(
            accountId,
            HttpClientRequest.get(eventUrl(calendarId, event.id))
          )
        );
      }).pipe(Effect.withSpan("CalendarProvider.insertEvent")),
    event: (accountId, calendarId, eventId) =>
      fetchEvent(accountId, calendarId, eventId).pipe(
        Effect.withSpan("CalendarProvider.event")
      ),
    respond: (accountId, calendarId, eventId, response) =>
      Effect.gen(function* () {
        const current = yield* fetchEvent(accountId, calendarId, eventId);
        if (Option.isNone(current) || current.value.etag === undefined) {
          return;
        }
        const attendees = (current.value.attendees ?? []).map((attendee) =>
          attendee.self ? { ...attendee, responseStatus: response } : attendee
        );
        yield* authorized(
          accountId,
          HttpClientRequest.patch(eventUrl(calendarId, eventId)).pipe(
            HttpClientRequest.setHeader("If-Match", current.value.etag),
            HttpClientRequest.setUrlParams({ sendUpdates: "all" }),
            HttpClientRequest.bodyUnsafeJson({ attendees })
          )
        ).pipe(
          Effect.flatMap(
            unlessChanged(eventId, (written) => read(Written, written))
          )
        );
      }).pipe(Effect.withSpan("CalendarProvider.respond")),
    patchEvent: (
      accountId,
      calendarId,
      event,
      { attendees, conference, sendUpdates, ...changes }
    ) =>
      authorized(
        accountId,
        HttpClientRequest.patch(eventUrl(calendarId, event.id)).pipe(
          HttpClientRequest.setHeader("If-Match", event.etag),
          HttpClientRequest.setUrlParams({
            ...(sendUpdates ? { sendUpdates } : {}),
            ...(conference ? { conferenceDataVersion: "1" } : {}),
          }),
          HttpClientRequest.bodyUnsafeJson({
            ...changes,
            ...(attendees
              ? { attendees: attendees.map((email) => ({ email })) }
              : {}),
            ...(conference
              ? {
                  conferenceData: {
                    createRequest: {
                      requestId: event.id,
                      conferenceSolutionKey: { type: "hangoutsMeet" },
                    },
                  },
                }
              : {}),
          })
        )
      ).pipe(
        Effect.flatMap(
          unlessChanged(event.id, (response) => read(Written, response))
        ),
        Effect.withSpan("CalendarProvider.patchEvent")
      ),
    deleteEvent: (accountId, calendarId, event) =>
      authorized(
        accountId,
        HttpClientRequest.del(eventUrl(calendarId, event.id)).pipe(
          event.etag === undefined
            ? identity
            : HttpClientRequest.setHeader("If-Match", event.etag)
        )
      ).pipe(
        Effect.flatMap(
          unlessChanged(event.id, (response) =>
            response.status < 300 || GONE.has(response.status)
              ? Effect.void
              : Effect.asVoid(read(Schema.Unknown, response))
          )
        ),
        Effect.withSpan("CalendarProvider.deleteEvent")
      ),
    calendars: (accountId) =>
      Stream.paginateChunkEffect(undefined, (pageToken: string | undefined) =>
        authorized(
          accountId,
          HttpClientRequest.get(`${api}/users/me/calendarList`).pipe(
            HttpClientRequest.setUrlParams(pageToken ? { pageToken } : {})
          )
        ).pipe(
          Effect.flatMap((response) => read(CalendarList, response)),
          Effect.map(
            (page) =>
              [
                Chunk.fromIterable(page.items.map(toEntry)),
                Option.fromNullable(page.nextPageToken),
              ] as const
          )
        )
      ).pipe(
        Stream.runCollect,
        Effect.map(Chunk.toReadonlyArray),
        Effect.withSpan("CalendarProvider.calendars")
      ),
    events: (accountId, calendarId, query, pageToken) =>
      Effect.gen(function* () {
        const response = yield* authorized(
          accountId,
          HttpClientRequest.get(
            `${api}/calendars/${encodeURIComponent(calendarId)}/events`
          ).pipe(HttpClientRequest.setUrlParams(queryParams(query, pageToken)))
        );
        if (response.status === 410) {
          return yield* new SyncTokenExpired();
        }
        const page = yield* read(EventsList, response);
        return {
          items: page.items,
          nextPageToken: Option.fromNullable(page.nextPageToken),
          nextSyncToken: Option.fromNullable(page.nextSyncToken),
        };
      }).pipe(
        Effect.withSpan("CalendarProvider.events"),
        Effect.annotateLogs({ accountId, query: query._tag })
      ),
    watch: (accountId, calendarId, channel) =>
      authorized(
        accountId,
        HttpClientRequest.post(
          `${api}/calendars/${encodeURIComponent(calendarId)}/events/watch`
        ).pipe(
          HttpClientRequest.bodyUnsafeJson({
            id: channel.id,
            type: "web_hook",
            address: channel.address,
            token: channel.token,
          })
        )
      ).pipe(
        Effect.flatMap((response) => read(Channel, response)),
        Effect.map((created) => ({
          id: created.id,
          resourceId: created.resourceId,
          expiresAt: new Date(created.expiration),
        })),
        Effect.withSpan("CalendarProvider.watch")
      ),
    freeBusy: (accountId, calendarIds, window) =>
      authorized(
        accountId,
        HttpClientRequest.post(`${api}/freeBusy`).pipe(
          HttpClientRequest.bodyUnsafeJson({
            timeMin: window.timeMin.toISOString(),
            timeMax: window.timeMax.toISOString(),
            items: calendarIds.map((id) => ({ id })),
          })
        )
      ).pipe(
        Effect.flatMap((response) => read(FreeBusy, response)),
        Effect.map(
          ({ calendars }) =>
            new Map(
              Object.entries(calendars)
                .filter(([, entry]) => entry.errors.length === 0)
                .map(([id, entry]) => [id, entry.busy])
            )
        ),
        Effect.withSpan("CalendarProvider.freeBusy", {
          attributes: { calendars: calendarIds.length },
        })
      ),
    stop: (accountId, channel) =>
      authorized(
        accountId,
        HttpClientRequest.post(`${api}/channels/stop`).pipe(
          HttpClientRequest.bodyUnsafeJson(channel)
        )
      ).pipe(
        Effect.flatMap((response) =>
          response.status === 404 || response.status < 300
            ? Effect.void
            : new Transient({ reason: `stop responded ${response.status}` })
        ),
        Effect.withSpan("CalendarProvider.stop")
      ),
  });
});

const toEntry = (item: (typeof CalendarList.Type)["items"][number]) => ({
  googleId: item.id,
  summary: item.summaryOverride ?? item.summary ?? item.id,
  timeZone: item.timeZone ?? "UTC",
  primary: item.primary ?? false,
  selected: item.selected ?? false,
  color: item.backgroundColor ?? null,
});

export const GoogleCalendarLive = Layer.effect(
  CalendarProvider,
  makeGoogleCalendar
);
