import { Clock, Duration, Effect } from "effect";
import { notifyCalendar } from "./calendar-channels";
import { insertEvent, updateEvent } from "./calendar-events";
import type { FakeState } from "./fake-state";
import type { FakeMessageInput } from "./mailbox";
import type { GmailFakeOperations } from "./operations-shape";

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

export const makeOperations = (state: FakeState): GmailFakeOperations => {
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

  return {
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
  };
};
