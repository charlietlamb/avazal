import {
  Clock,
  Config,
  Context,
  Duration,
  Effect,
  Layer,
  Runtime,
} from "effect";
import type { FakeBounce } from "./bounces";
import {
  type FakeCalendar,
  type FakeEvent,
  type FakeEventInput,
  type FakeEventTime,
  type FakeInvite,
  insertEvent,
  makeCalendarState,
  notifyCalendar,
  updateEvent,
} from "./calendar";
import { makeConsentState } from "./consent";
import { type FakeMessageInput, Mailbox, type StoredMessage } from "./mailbox";
import {
  addConnection,
  addOtherContact,
  type FakePersonInput,
  makePeopleState,
  removeOtherContact,
  updatePerson,
} from "./people";
import {
  type FakeCompliance,
  type FakePostmasterDay,
  makePostmasterState,
} from "./postmaster";
import {
  type FakeAlias,
  type FakeRequest,
  type FakeState,
  handle,
  type SentRaw,
  subjectOf,
} from "./routes";

export type {
  FakeCalendar,
  FakeEvent,
  FakeEventInput,
  FakeEventTime,
} from "./calendar";
export type { FakeOtherContactInput, FakePersonInput } from "./people";
export type { FakeCompliance, FakePostmasterDay } from "./postmaster";

export interface FakeGoogleCalendar {
  readonly addCalendar: (calendar: FakeCalendar) => Effect.Effect<void>;
  readonly addEvent: (
    calendarId: string,
    input: FakeEventInput
  ) => Effect.Effect<FakeEvent>;
  readonly cancelEvent: (
    calendarId: string,
    eventId: string
  ) => Effect.Effect<FakeEvent | undefined>;
  readonly flushNotifications: () => Effect.Effect<void>;
  readonly invalidateTokens: () => Effect.Effect<void>;
  readonly invites: () => Effect.Effect<readonly FakeInvite[]>;
  readonly moveEvent: (
    calendarId: string,
    eventId: string,
    time: { readonly end: FakeEventTime; readonly start: FakeEventTime }
  ) => Effect.Effect<FakeEvent | undefined>;
  readonly notify: (calendarId: string) => Effect.Effect<void>;
}

export interface FakeGooglePeople {
  readonly addConnection: (person: FakePersonInput) => Effect.Effect<string>;
  readonly addOtherContact: (contact: FakePersonInput) => Effect.Effect<string>;
  readonly expireTokens: () => Effect.Effect<void>;
  readonly removeOtherContact: (resourceName: string) => Effect.Effect<void>;
  readonly revokeAccess: () => Effect.Effect<void>;
  readonly updatePerson: (
    resourceName: string,
    patch: Partial<FakePersonInput>
  ) => Effect.Effect<void>;
}

export interface FakePostmaster {
  readonly forbid: (domain: string) => Effect.Effect<void>;
  readonly publishTxt: (domain: string) => Effect.Effect<void>;
  readonly registered: () => Effect.Effect<
    Readonly<Record<string, { readonly verified: boolean }>>
  >;
  readonly setCompliance: (
    domain: string,
    compliance: FakeCompliance
  ) => Effect.Effect<void>;
  readonly setStats: (
    domain: string,
    days: readonly FakePostmasterDay[]
  ) => Effect.Effect<void>;
}

const isGmailApi = (request: Request) => {
  const { pathname } = new URL(request.url);
  return pathname.startsWith("/gmail/") || pathname.startsWith("/batch/gmail");
};

export interface GmailFakeShape {
  readonly baseUrl: string;
  readonly bounce: (address: string, bounce: FakeBounce) => Effect.Effect<void>;
  readonly calendar: FakeGoogleCalendar;
  readonly consentAs: (email: string) => Effect.Effect<void>;
  readonly deliver: (input: FakeMessageInput) => Effect.Effect<StoredMessage>;
  readonly denyScopes: (scopes: readonly string[]) => Effect.Effect<void>;
  readonly emailAddress: string;
  readonly expireHistory: () => Effect.Effect<void>;
  readonly failNext: (path: string, status: number) => Effect.Effect<void>;
  readonly fileAsSpam: (address: string) => Effect.Effect<void>;
  readonly flagUnsafe: (url: string) => Effect.Effect<void>;
  readonly grantedScopes: () => Effect.Effect<readonly string[]>;
  readonly labelsOf: (
    messageId: string
  ) => Effect.Effect<readonly string[] | undefined>;
  readonly modify: (
    messageId: string,
    labels: {
      readonly add?: readonly string[];
      readonly remove?: readonly string[];
    }
  ) => Effect.Effect<StoredMessage | undefined>;
  readonly people: FakeGooglePeople;
  readonly postmaster: FakePostmaster;
  readonly rateLimit: (
    retryAfter: Duration.DurationInput
  ) => Effect.Effect<void>;
  readonly refuseConsent: () => Effect.Effect<void>;
  readonly remove: (messageId: string) => Effect.Effect<void>;
  readonly requests: () => Effect.Effect<readonly FakeRequest[]>;
  readonly revokeToken: () => Effect.Effect<void>;
  readonly revokeUrl: string;
  readonly scopeRequests: () => Effect.Effect<readonly (readonly string[])[]>;
  readonly sent: () => Effect.Effect<readonly SentRaw[]>;
  readonly setAliases: (aliases: readonly FakeAlias[]) => Effect.Effect<void>;
  readonly setLatency: (latency: Duration.DurationInput) => Effect.Effect<void>;
  readonly setSignature: (html: string | null) => Effect.Effect<void>;
  readonly signInAs: (email: string | undefined) => Effect.Effect<void>;
  readonly subject: string;
  readonly tokenUrl: string;
  readonly watchExpiration: () => Effect.Effect<number | undefined>;
}

export class GmailFake extends Context.Tag("@avazal/gmail-fake/GmailFake")<
  GmailFake,
  GmailFakeShape
>() {}

const ANGLE_ADDRESS = /<([^>]+)>\s*$/;

const filedBySender = (
  state: FakeState,
  input: FakeMessageInput
): FakeMessageInput => {
  const sender = (input.from.match(ANGLE_ADDRESS)?.[1] ?? input.from)
    .trim()
    .toLowerCase();
  return state.spamSenders.has(sender)
    ? { ...input, labelIds: ["SPAM", "UNREAD"] }
    : input;
};

export const makeGmailFake = (emailAddress: string, port = 0) =>
  Effect.gen(function* () {
    const runtime = yield* Effect.runtime<never>();
    const now = () => Runtime.runSync(runtime)(Clock.currentTimeMillis);
    const logRequests = yield* Config.boolean("GOOGLE_FAKE_LOG_REQUESTS").pipe(
      Config.withDefault(false),
      Effect.orDie
    );
    const state: FakeState = {
      mailbox: new Mailbox(emailAddress),
      accessTokens: new Set(),
      aliases: [],
      bounces: new Map(),
      calendar: makeCalendarState(emailAddress),
      consent: makeConsentState(),
      logRequests,
      people: makePeopleState(),
      postmaster: makePostmasterState(),
      unsafeUrls: new Set(),
      spamSenders: new Set(),
      failures: [],
      latencyMs: 0,
      requests: [],
      revoked: false,
      rateLimitedUntil: undefined,
      sent: [],
      signature: null,
      watchExpiration: undefined,
    };
    const server = yield* Effect.acquireRelease(
      Effect.sync(() =>
        Bun.serve({
          hostname: "127.0.0.1",
          port,
          fetch: async (request) => {
            if (state.latencyMs > 0 && isGmailApi(request)) {
              await Bun.sleep(state.latencyMs);
            }
            return handle(state, request, now());
          },
        })
      ),
      (server) => Effect.promise(() => server.stop(true))
    );
    const baseUrl = `http://127.0.0.1:${server.port}`;
    const calendar = state.calendar;
    const updateIn = (
      calendarId: string,
      eventId: string,
      changes: Parameters<typeof updateEvent>[2]
    ) =>
      Effect.map(Clock.currentTimeMillis, (millis) =>
        calendar.events.get(eventId)?.calendarId === calendarId
          ? updateEvent(calendar, eventId, changes, millis)
          : undefined
      );

    return GmailFake.of({
      baseUrl,
      tokenUrl: `${baseUrl}/token`,
      revokeUrl: `${baseUrl}/revoke`,
      emailAddress,
      subject: subjectOf(emailAddress),
      deliver: (input) =>
        Clock.currentTimeMillis.pipe(
          Effect.map((millis) =>
            state.mailbox.deliver(filedBySender(state, input), millis)
          )
        ),
      fileAsSpam: (address) =>
        Effect.sync(() => {
          state.spamSenders.add(address.toLowerCase());
        }),
      remove: (messageId) => Effect.sync(() => state.mailbox.remove(messageId)),
      flagUnsafe: (url) =>
        Effect.sync(() => {
          state.unsafeUrls.add(url);
        }),
      bounce: (address, bounce) =>
        Effect.sync(() => {
          state.bounces.set(address.toLowerCase(), bounce);
        }),
      expireHistory: () => Effect.sync(() => state.mailbox.expireHistory()),
      labelsOf: (messageId) =>
        Effect.sync(() => {
          const labels = state.mailbox.messages.get(messageId)?.labelIds;
          return labels === undefined ? undefined : [...labels];
        }),
      modify: (messageId, { add = [], remove = [] }) =>
        Effect.sync(() => state.mailbox.modify(messageId, add, remove)),
      setLatency: (latency) =>
        Effect.sync(() => {
          state.latencyMs = Duration.toMillis(latency);
        }),
      failNext: (path, status) =>
        Effect.sync(() => {
          state.failures.push({ path, status });
        }),
      rateLimit: (retryAfter) =>
        Effect.gen(function* () {
          const millis = yield* Clock.currentTimeMillis;
          state.rateLimitedUntil = millis + Duration.toMillis(retryAfter);
        }),
      revokeToken: () =>
        Effect.sync(() => {
          state.revoked = true;
        }),
      requests: () => Effect.sync(() => [...state.requests]),
      sent: () => Effect.sync(() => [...state.sent]),
      setAliases: (aliases) =>
        Effect.sync(() => {
          state.aliases = aliases;
        }),
      setSignature: (html) =>
        Effect.sync(() => {
          state.signature = html;
        }),
      watchExpiration: () => Effect.sync(() => state.watchExpiration),
      consentAs: (email) =>
        Effect.sync(() => {
          state.consent.nextIdentity = email;
        }),
      denyScopes: (scopes) =>
        Effect.sync(() => {
          state.consent.denied = new Set(scopes);
        }),
      refuseConsent: () =>
        Effect.sync(() => {
          state.consent.refuseNext = true;
        }),
      grantedScopes: () =>
        Effect.sync(() => [
          ...(state.consent.granted.get(state.mailbox.emailAddress) ?? []),
        ]),
      signInAs: (email) =>
        Effect.sync(() => {
          state.consent.signedInAs = email;
        }),
      scopeRequests: () => Effect.sync(() => [...state.consent.requested]),
      calendar: {
        addCalendar: (entry) =>
          Effect.sync(() => {
            calendar.calendars.set(entry.id, entry);
          }),
        addEvent: (calendarId, input) =>
          Effect.map(Clock.currentTimeMillis, (millis) =>
            insertEvent(calendar, calendarId, input, millis)
          ),
        moveEvent: (calendarId, eventId, time) =>
          updateIn(calendarId, eventId, time),
        cancelEvent: (calendarId, eventId) =>
          updateIn(calendarId, eventId, { status: "cancelled" }),
        invalidateTokens: () =>
          Effect.sync(() => {
            calendar.epoch += 1;
          }),
        invites: () => Effect.sync(() => [...calendar.invites]),
        notify: (calendarId) =>
          Effect.map(Clock.currentTimeMillis, (millis) =>
            notifyCalendar(calendar, calendarId, millis)
          ),
        flushNotifications: () =>
          Effect.promise(() => calendar.delivery).pipe(Effect.asVoid),
      },
      people: {
        addOtherContact: (contact) =>
          Effect.sync(() => addOtherContact(state.people, contact)),
        addConnection: (person) =>
          Effect.sync(() => addConnection(state.people, person)),
        updatePerson: (resourceName, patch) =>
          Effect.sync(() => updatePerson(state.people, resourceName, patch)),
        removeOtherContact: (resourceName) =>
          Effect.sync(() => removeOtherContact(state.people, resourceName)),
        expireTokens: () =>
          Effect.sync(() => {
            state.people.epoch += 1;
          }),
        revokeAccess: () =>
          Effect.sync(() => {
            state.people.revoked = true;
          }),
      },
      postmaster: {
        forbid: (domain) =>
          Effect.sync(() => {
            state.postmaster.forbidden.add(domain);
          }),
        publishTxt: (domain) =>
          Effect.sync(() => {
            state.postmaster.published.add(domain);
          }),
        registered: () =>
          Effect.sync(() =>
            Object.fromEntries(
              [...state.postmaster.registered].map(([domain, entry]) => [
                domain,
                { verified: entry.verified },
              ])
            )
          ),
        setCompliance: (domain, compliance) =>
          Effect.sync(() => {
            state.postmaster.compliance.set(domain, compliance);
          }),
        setStats: (domain, days) =>
          Effect.sync(() => {
            state.postmaster.stats.set(domain, days);
          }),
      },
    });
  });

export const GmailFakeLive = Layer.scoped(
  GmailFake,
  makeGmailFake("owner@example.com")
);
