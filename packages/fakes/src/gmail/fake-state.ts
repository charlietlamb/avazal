import { type ConsentState, makeConsentState } from "./auth/consent";
import {
  type CalendarState,
  makeCalendarState,
  type Warn,
} from "./calendar/calendar-state";
import type { FakeBounce } from "./mail/bounces";
import { Mailbox, type StoredMessage } from "./mail/mailbox";
import { makePostmasterState, type PostmasterState } from "./postmaster";

export interface FakeRequest {
  readonly method: string;
  readonly path: string;
  readonly query: string;
}

export interface SentRaw extends StoredMessage {
  readonly raw: string;
}

export interface FakeAlias {
  readonly displayName?: string;
  readonly isDefault?: boolean;
  readonly sendAsEmail: string;
  readonly signature?: string;
  readonly verificationStatus: "accepted" | "pending";
}

interface FakeFailure {
  readonly path: string;
  readonly status: number;
}

export interface FakeState {
  readonly accessTokens: Set<string>;
  aliases: readonly FakeAlias[];
  readonly bounces: Map<string, FakeBounce>;
  readonly calendar: CalendarState;
  readonly consent: ConsentState;
  readonly failures: FakeFailure[];
  latencyMs: number;
  readonly logRequests: boolean;
  readonly mailbox: Mailbox;
  readonly postmaster: PostmasterState;
  rateLimitedUntil: number | undefined;
  readonly requests: FakeRequest[];
  revoked: boolean;
  readonly sent: SentRaw[];
  signature: string | null;
  readonly spamSenders: Set<string>;
  readonly unsafeUrls: Set<string>;
}

export const API_PREFIX = "/gmail/v1/users/me";

export const makeFakeState = (
  emailAddress: string,
  logRequests: boolean,
  warn: Warn
): FakeState => ({
  mailbox: new Mailbox(emailAddress),
  accessTokens: new Set(),
  aliases: [],
  bounces: new Map(),
  calendar: makeCalendarState(emailAddress, warn),
  consent: makeConsentState(),
  logRequests,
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
});
