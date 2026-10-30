import {
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Ref,
  Schedule,
  Schema,
} from "effect";
import type { SlackRead } from "./sync";

const THREADS_PAGE = 100;
const MAX_THREAD_PAGES = 50;
const RETRIES = 5;
const TRANSIENT_DELAY = Duration.seconds(1);
const DEFAULT_RETRY_AFTER = Duration.seconds(5);
const UNREAD = /^0+\.0+$/;
const AUTH_ERRORS: ReadonlySet<string> = new Set([
  "not_authed",
  "invalid_auth",
  "token_revoked",
  "token_expired",
  "account_inactive",
]);

export interface SlackResponse {
  readonly json: unknown;
  readonly ok: boolean;
  readonly retryAfterMs: number | null;
  readonly status: number;
}

export class SlackTransport extends Context.Tag(
  "@avazal/desktop/SlackTransport"
)<
  SlackTransport,
  {
    readonly post: (
      method: string,
      body: URLSearchParams
    ) => Effect.Effect<SlackResponse>;
    readonly refresh: (teamId: string) => Effect.Effect<Option.Option<string>>;
    readonly token: (teamId: string) => Effect.Effect<Option.Option<string>>;
  }
>() {}

class SlackSignedOut extends Schema.TaggedError<SlackSignedOut>()(
  "SlackSignedOut",
  {}
) {}

export class SlackAuthExpired extends Schema.TaggedError<SlackAuthExpired>()(
  "SlackAuthExpired",
  { error: Schema.String }
) {}

export class SlackRateLimited extends Schema.TaggedError<SlackRateLimited>()(
  "SlackRateLimited",
  { method: Schema.String, retryAfterMs: Schema.Number }
) {}

export class SlackCallFailed extends Schema.TaggedError<SlackCallFailed>()(
  "SlackCallFailed",
  { method: Schema.String, error: Schema.String, transient: Schema.Boolean }
) {}

export type SlackWebError =
  | SlackSignedOut
  | SlackAuthExpired
  | SlackRateLimited
  | SlackCallFailed;

const Envelope = Schema.Struct({
  ok: Schema.optional(Schema.Boolean),
  error: Schema.optional(Schema.String),
});

const NextCursor = Schema.optional(
  Schema.Struct({ next_cursor: Schema.optional(Schema.String) })
);

const AuthTest = Schema.Struct({
  user_id: Schema.String,
  team_id: Schema.String,
});

const ThreadsPage = Schema.Struct({
  subscriptions: Schema.optionalWith(
    Schema.Array(
      Schema.Struct({
        channel_id: Schema.String,
        timestamp: Schema.String,
        last_read: Schema.optional(Schema.String),
      })
    ),
    { default: () => [] }
  ),
  response_metadata: NextCursor,
});

const ChannelCount = Schema.Struct({
  id: Schema.String,
  latest: Schema.optional(Schema.String),
  has_unreads: Schema.optional(Schema.Boolean),
  mention_count: Schema.optional(Schema.Number),
});
const Counts = Schema.Struct({
  channels: Schema.optionalWith(Schema.Array(ChannelCount), {
    default: () => [],
  }),
  mpims: Schema.optionalWith(Schema.Array(ChannelCount), {
    default: () => [],
  }),
  ims: Schema.optionalWith(Schema.Array(ChannelCount), { default: () => [] }),
});

const History = Schema.Struct({
  messages: Schema.optionalWith(Schema.Array(Schema.Unknown), {
    default: () => [],
  }),
  has_more: Schema.optionalWith(Schema.Boolean, { default: () => false }),
  response_metadata: NextCursor,
});

const decodeEnvelope = Schema.decodeUnknownOption(Envelope);

const toPage = (result: typeof History.Type) => ({
  messages: result.messages,
  hasMore: result.has_more,
  nextCursor: result.response_metadata?.next_cursor || null,
});

export interface SlackIdentity {
  readonly memberId: string;
  readonly teamId: string;
}

export interface FollowedThread {
  readonly conversationId: string;
  readonly lastReadId: string | null;
  readonly rootId: string;
}

export interface ConversationCount {
  readonly latest: string | null;
  readonly unread: boolean;
}

export interface HistoryRequest {
  readonly channel: string;
  readonly cursor?: string | null | undefined;
  readonly latest?: string | null | undefined;
  readonly limit: number;
  readonly oldest?: string | null | undefined;
}

const present = (params: Readonly<Record<string, string | null | undefined>>) =>
  Object.fromEntries(
    Object.entries(params).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string"
    )
  );

export interface RepliesRequest {
  readonly channel: string;
  readonly cursor?: string | null | undefined;
  readonly limit: number;
  readonly rootId: string;
}

export interface HistoryPage {
  readonly hasMore: boolean;
  readonly messages: readonly unknown[];
  readonly nextCursor: string | null;
}

const classify = (
  method: string,
  response: SlackResponse
): Effect.Effect<
  unknown,
  SlackAuthExpired | SlackRateLimited | SlackCallFailed
> => {
  const envelope = Option.getOrElse(decodeEnvelope(response.json), () => ({
    ok: undefined,
    error: undefined,
  }));
  if (response.status === 429 || envelope.error === "ratelimited") {
    return Effect.fail(
      new SlackRateLimited({
        method,
        retryAfterMs:
          response.retryAfterMs ?? Duration.toMillis(DEFAULT_RETRY_AFTER),
      })
    );
  }
  if (!response.ok) {
    return Effect.fail(
      new SlackCallFailed({
        method,
        error: `http_${response.status}`,
        transient: response.status === 0 || response.status >= 500,
      })
    );
  }
  if (envelope.ok !== true) {
    const error = envelope.error ?? "unknown";
    return Effect.fail(
      AUTH_ERRORS.has(error)
        ? new SlackAuthExpired({ error })
        : new SlackCallFailed({ method, error, transient: false })
    );
  }
  return Effect.succeed(response.json);
};

const isRetryable = (error: SlackWebError) =>
  error._tag === "SlackRateLimited" ||
  (error._tag === "SlackCallFailed" && error.transient);

const backoff = Schedule.identity<SlackWebError>().pipe(
  Schedule.addDelay((error) =>
    error._tag === "SlackRateLimited"
      ? Duration.millis(error.retryAfterMs)
      : TRANSIENT_DELAY
  ),
  Schedule.intersect(Schedule.recurs(RETRIES))
);

export class SlackWeb extends Context.Tag("@avazal/desktop/SlackWeb")<
  SlackWeb,
  {
    readonly counts: (
      teamId: string
    ) => Effect.Effect<ReadonlyMap<string, ConversationCount>, SlackWebError>;
    readonly followedThreads: (
      teamId: string
    ) => Effect.Effect<readonly FollowedThread[], SlackWebError>;
    readonly history: (
      teamId: string,
      request: HistoryRequest
    ) => Effect.Effect<HistoryPage, SlackWebError>;
    readonly identity: (
      teamId: string
    ) => Effect.Effect<SlackIdentity, SlackWebError>;
    readonly replies: (
      teamId: string,
      request: RepliesRequest
    ) => Effect.Effect<HistoryPage, SlackWebError>;
  }
>() {}

export const SlackWebLive = Layer.effect(
  SlackWeb,
  Effect.gen(function* () {
    const transport = yield* SlackTransport;
    const cooldowns = yield* Ref.make<ReadonlyMap<string, number>>(new Map());

    const waitForCooldown = (teamId: string) =>
      Effect.gen(function* () {
        const until = (yield* Ref.get(cooldowns)).get(teamId) ?? 0;
        const now = yield* Clock.currentTimeMillis;
        if (until > now) {
          yield* Effect.sleep(Duration.millis(until - now));
        }
      });

    const coolDown = (teamId: string, error: SlackRateLimited) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Ref.update(cooldowns, (all) =>
          new Map(all).set(
            teamId,
            Math.max(all.get(teamId) ?? 0, now + error.retryAfterMs)
          )
        )
      );

    const attempt = (
      teamId: string,
      token: string,
      method: string,
      params: Readonly<Record<string, string>>
    ) =>
      waitForCooldown(teamId).pipe(
        Effect.zipRight(
          transport.post(method, new URLSearchParams({ ...params, token }))
        ),
        Effect.flatMap((response) => classify(method, response)),
        Effect.tapError((error) =>
          error._tag === "SlackRateLimited"
            ? coolDown(teamId, error)
            : Effect.void
        )
      );

    const signedIn = (lookup: Effect.Effect<Option.Option<string>>) =>
      Effect.flatMap(
        lookup,
        Option.match({
          onNone: () => Effect.fail(new SlackSignedOut()),
          onSome: Effect.succeed,
        })
      );

    const call = <A, I>(
      teamId: string,
      method: string,
      params: Readonly<Record<string, string>>,
      schema: Schema.Schema<A, I>
    ) =>
      Effect.flatMap(signedIn(transport.token(teamId)), (token) =>
        attempt(teamId, token, method, params)
      ).pipe(
        Effect.catchTag("SlackAuthExpired", () =>
          Effect.flatMap(signedIn(transport.refresh(teamId)), (token) =>
            attempt(teamId, token, method, params)
          )
        ),
        Effect.retry({ schedule: backoff, while: isRetryable }),
        Effect.flatMap((json) =>
          Schema.decodeUnknown(schema)(json).pipe(
            Effect.mapError(
              () =>
                new SlackCallFailed({
                  method,
                  error: "decode",
                  transient: false,
                })
            )
          )
        ),
        Effect.withSpan("SlackWeb.call", { attributes: { method } })
      );

    const identity = (teamId: string) =>
      Effect.map(call(teamId, "auth.test", {}, AuthTest), (auth) => ({
        memberId: auth.user_id,
        teamId: auth.team_id,
      })).pipe(Effect.withSpan("SlackWeb.identity"));

    const followedThreads = (teamId: string) =>
      Effect.gen(function* () {
        const threads: FollowedThread[] = [];
        let cursor = "";
        for (let page = 0; page < MAX_THREAD_PAGES; page++) {
          const result = yield* call(
            teamId,
            "subscriptions.thread.getTimestamps",
            {
              mode: "all_subscriptions",
              limit: String(THREADS_PAGE),
              priority_mode: "all",
              fetch_threads_state: "false",
              ...(cursor ? { cursor } : {}),
            },
            ThreadsPage
          );
          threads.push(
            ...result.subscriptions.map((sub) => ({
              conversationId: sub.channel_id,
              rootId: sub.timestamp,
              lastReadId:
                sub.last_read && !UNREAD.test(sub.last_read)
                  ? sub.last_read
                  : null,
            }))
          );
          cursor = result.response_metadata?.next_cursor ?? "";
          if (!cursor) {
            return threads;
          }
        }
        return yield* new SlackCallFailed({
          method: "subscriptions.thread.getTimestamps",
          error: "too_many_threads",
          transient: false,
        });
      }).pipe(Effect.withSpan("SlackWeb.followedThreads"));

    const counts = (teamId: string) =>
      Effect.map(
        call(
          teamId,
          "client.counts",
          { thread_counts_by_channel: "false", org_wide_aware: "true" },
          Counts
        ),
        (result) =>
          new Map(
            [...result.channels, ...result.mpims, ...result.ims].map(
              (entry) =>
                [
                  entry.id,
                  {
                    latest: entry.latest ?? null,
                    unread:
                      entry.has_unreads === true ||
                      (entry.mention_count ?? 0) > 0,
                  },
                ] as const
            )
          )
      ).pipe(Effect.withSpan("SlackWeb.counts"));

    const history = (teamId: string, request: HistoryRequest) =>
      Effect.map(
        call(
          teamId,
          "conversations.history",
          present({
            channel: request.channel,
            limit: String(request.limit),
            inclusive: "false",
            latest: request.latest,
            oldest: request.oldest,
            cursor: request.cursor,
          }),
          History
        ),
        toPage
      ).pipe(
        Effect.withSpan("SlackWeb.history", {
          attributes: { channel: request.channel },
        })
      );

    const replies = (teamId: string, request: RepliesRequest) =>
      Effect.map(
        call(
          teamId,
          "conversations.replies",
          present({
            channel: request.channel,
            ts: request.rootId,
            limit: String(request.limit),
            cursor: request.cursor,
          }),
          History
        ),
        toPage
      ).pipe(
        Effect.withSpan("SlackWeb.replies", {
          attributes: { channel: request.channel },
        })
      );

    return SlackWeb.of({ counts, followedThreads, history, identity, replies });
  })
);

export const readFollowedThreads = (
  teamId: string
): Effect.Effect<SlackRead, never, SlackWeb> =>
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const who = yield* web.identity(teamId);
    const threads = yield* web.followedThreads(teamId);
    return { ok: true as const, ...who, threads };
  }).pipe(
    Effect.catchAll((error) =>
      Effect.succeed({ ok: false as const, error: slackReadError(error) })
    )
  );

const slackReadError = (error: SlackWebError) => {
  switch (error._tag) {
    case "SlackSignedOut":
      return "signed_out";
    case "SlackAuthExpired":
      return "auth";
    case "SlackRateLimited":
      return "ratelimited";
    default:
      return error.error;
  }
};
