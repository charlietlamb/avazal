import { AuthTest } from "@avazal/slack/schemas/auth-test";
import { paged } from "@avazal/slack/schemas/responses";
import { nextCursor } from "@avazal/slack/transport/cursor-stream";
import { Context, Effect, Layer, Option, Ref, Schema } from "effect";
import { SlackPacer } from "./pacer";
import {
  backoff,
  classify,
  isRetryable,
  SlackCallFailed,
  SlackSignedOut,
  type SlackWebError,
} from "./slack-errors";
import { SlackTransport } from "./slack-transport";

const PACED_METHODS: ReadonlySet<string> = new Set([
  "conversations.history",
  "conversations.replies",
]);

const OWN_LIMIT_METHODS: ReadonlySet<string> = new Set([
  "chat.postMessage",
  "chat.update",
  "chat.delete",
  "reactions.add",
  "reactions.remove",
]);

const limitOf = (teamId: string, method: string) =>
  OWN_LIMIT_METHODS.has(method) ? `${teamId}/${method}` : teamId;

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
  ...paged,
});

const toPage = (result: typeof History.Type) => ({
  messages: result.messages,
  hasMore: result.has_more,
  next: nextCursor(result).pipe(Option.filter(() => result.has_more)),
});

export type HistoryPage = ReturnType<typeof toPage>;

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

export class SlackWeb extends Context.Tag("@avazal/desktop/SlackWeb")<
  SlackWeb,
  {
    readonly call: <A, I>(
      teamId: string,
      method: string,
      params: Readonly<Record<string, string>>,
      schema: Schema.Schema<A, I>
    ) => Effect.Effect<A, SlackWebError>;
    readonly counts: (
      teamId: string
    ) => Effect.Effect<ReadonlyMap<string, ConversationCount>, SlackWebError>;
    readonly history: (
      teamId: string,
      request: HistoryRequest
    ) => Effect.Effect<HistoryPage, SlackWebError>;
    readonly identity: (
      teamId: string
    ) => Effect.Effect<AuthTest, SlackWebError>;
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
    const pacer = yield* SlackPacer;
    const identities = yield* Ref.make<
      ReadonlyMap<string, { readonly auth: AuthTest; readonly token: string }>
    >(new Map());

    const attempt = (
      teamId: string,
      token: string,
      method: string,
      params: Readonly<Record<string, string>>
    ) => {
      const send = transport.post(
        method,
        new URLSearchParams({ ...params, token })
      );
      const limit = limitOf(teamId, method);
      return (
        PACED_METHODS.has(method)
          ? pacer.paced(teamId, send)
          : Effect.zipRight(pacer.ready(limit), send)
      ).pipe(
        Effect.flatMap((response) => classify(method, response)),
        Effect.tapError((error) =>
          error._tag === "SlackRateLimited"
            ? pacer.coolDown(limit, error.retryAfterMs)
            : Effect.void
        )
      );
    };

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
      Effect.gen(function* () {
        const token = yield* signedIn(transport.token(teamId));
        const known = (yield* Ref.get(identities)).get(teamId);
        if (known?.token === token) {
          return known.auth;
        }
        const auth = yield* call(teamId, "auth.test", {}, AuthTest);
        const current = yield* transport.token(teamId);
        if (Option.isSome(current)) {
          yield* Ref.update(identities, (all) =>
            new Map(all).set(teamId, { token: current.value, auth })
          );
        }
        return auth;
      }).pipe(Effect.withSpan("SlackWeb.identity"));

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

    return SlackWeb.of({ call, counts, history, identity, replies });
  })
);
