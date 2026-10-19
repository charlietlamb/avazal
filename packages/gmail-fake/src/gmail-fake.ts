import { Clock, Context, Duration, Effect, Layer, Runtime } from "effect";
import type { FakeBounce } from "./bounces";
import { type FakeMessageInput, Mailbox, type StoredMessage } from "./mailbox";
import {
  type FakeAlias,
  type FakeRequest,
  type FakeState,
  handle,
  type SentRaw,
  subjectOf,
} from "./routes";

export interface GmailFakeShape {
  readonly baseUrl: string;
  readonly bounce: (address: string, bounce: FakeBounce) => Effect.Effect<void>;
  readonly deliver: (input: FakeMessageInput) => Effect.Effect<StoredMessage>;
  readonly emailAddress: string;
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
  readonly rateLimit: (
    retryAfter: Duration.DurationInput
  ) => Effect.Effect<void>;
  readonly remove: (messageId: string) => Effect.Effect<void>;
  readonly requests: () => Effect.Effect<readonly FakeRequest[]>;
  readonly revokeToken: () => Effect.Effect<void>;
  readonly sent: () => Effect.Effect<readonly SentRaw[]>;
  readonly setAliases: (aliases: readonly FakeAlias[]) => Effect.Effect<void>;
  readonly setSignature: (html: string | null) => Effect.Effect<void>;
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
    const state: FakeState = {
      mailbox: new Mailbox(emailAddress),
      accessTokens: new Set(),
      aliases: [],
      bounces: new Map(),
      unsafeUrls: new Set(),
      spamSenders: new Set(),
      failures: [],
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
          fetch: (request) => handle(state, request, now()),
        })
      ),
      (server) => Effect.promise(() => server.stop(true))
    );
    const baseUrl = `http://127.0.0.1:${server.port}`;

    return GmailFake.of({
      baseUrl,
      tokenUrl: `${baseUrl}/token`,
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
    });
  });

export const GmailFakeLive = Layer.scoped(
  GmailFake,
  makeGmailFake("owner@example.com")
);
