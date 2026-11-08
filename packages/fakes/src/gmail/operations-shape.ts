import type { Duration, Effect } from "effect";
import type {
  FakeCalendar,
  FakeEvent,
  FakeEventInput,
  FakeEventTime,
  FakeInvite,
} from "./calendar/calendar-state";
import type { FakeAlias, FakeRequest, SentRaw } from "./fake-state";
import type { FakeBounce } from "./mail/bounces";
import type { FakeMessageInput, StoredMessage } from "./mail/mailbox";
import type { FakeCompliance, FakePostmasterDay } from "./postmaster";

interface FakeGoogleCalendar {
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

interface FakePostmaster {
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

export interface GmailFakeOperations {
  readonly bounce: (address: string, bounce: FakeBounce) => Effect.Effect<void>;
  readonly calendar: FakeGoogleCalendar;
  readonly consentAs: (email: string) => Effect.Effect<void>;
  readonly deliver: (input: FakeMessageInput) => Effect.Effect<StoredMessage>;
  readonly denyScopes: (scopes: readonly string[]) => Effect.Effect<void>;
  readonly expireHistory: () => Effect.Effect<void>;
  readonly failNext: (path: string, status: number) => Effect.Effect<void>;
  readonly fileAsSpam: (address: string) => Effect.Effect<void>;
  readonly flagUnsafe: (url: string) => Effect.Effect<void>;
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
  readonly postmaster: FakePostmaster;
  readonly rateLimit: (
    retryAfter: Duration.DurationInput
  ) => Effect.Effect<void>;
  readonly refuseConsent: () => Effect.Effect<void>;
  readonly remove: (messageId: string) => Effect.Effect<void>;
  readonly requests: () => Effect.Effect<readonly FakeRequest[]>;
  readonly revokeToken: () => Effect.Effect<void>;
  readonly scopeRequests: () => Effect.Effect<readonly (readonly string[])[]>;
  readonly sent: () => Effect.Effect<readonly SentRaw[]>;
  readonly setAliases: (aliases: readonly FakeAlias[]) => Effect.Effect<void>;
  readonly setLatency: (latency: Duration.DurationInput) => Effect.Effect<void>;
  readonly setSignature: (html: string | null) => Effect.Effect<void>;
  readonly signInAs: (email: string | undefined) => Effect.Effect<void>;
}
