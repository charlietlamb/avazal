import { SlackConversation } from "@avazal/slack/schemas/conversation";
import {
  Config,
  Data,
  Duration,
  Effect,
  Redacted,
  Schedule,
  Schema,
} from "effect";

const slackApi = Config.string("SLACK_API_URL").pipe(
  Config.withDefault("https://slack.com/api")
);
const PAGE = 200;
const TYPES = "public_channel,private_channel";

const TeamIds = Schema.optional(Schema.Array(Schema.String));

const SlackChannel = SlackConversation.pipe(
  Schema.extend(
    Schema.Struct({
      is_frozen: Schema.optional(Schema.Boolean),
      conversation_host_id: Schema.optional(Schema.String),
      context_team_id: Schema.optional(Schema.String),
      connected_team_ids: TeamIds,
      pending_connected_team_ids: TeamIds,
    })
  )
);
export type SlackChannel = typeof SlackChannel.Type;

const SlackReply = Schema.Struct({
  ok: Schema.Boolean,
  error: Schema.optional(Schema.String),
  channel: Schema.optional(SlackChannel),
  channels: Schema.optional(Schema.Array(SlackChannel)),
  members: Schema.optional(Schema.Array(Schema.String)),
  response_metadata: Schema.optional(
    Schema.Struct({ next_cursor: Schema.optional(Schema.String) })
  ),
  user_id: Schema.optional(Schema.String),
});
type SlackReply = typeof SlackReply.Type;

const decodeReply = Schema.decodeUnknown(SlackReply);

class SlackRefused extends Data.TaggedError("SlackRefused")<{
  readonly error: string;
  readonly method: string;
}> {}

class SlackBusy extends Data.TaggedError("SlackBusy") {}

const busyRetry = Schedule.spaced(Duration.seconds(15)).pipe(
  Schedule.intersect(Schedule.recurs(8))
);

const readsAt = (api: string, token: Redacted.Redacted<string>) => {
  const call = (method: string, params: Record<string, string>) =>
    Effect.tryPromise(() =>
      fetch(`${api}/${method}`, {
        method: "POST",
        headers: { authorization: `Bearer ${Redacted.value(token)}` },
        body: new URLSearchParams(params),
      })
    ).pipe(
      Effect.orDie,
      Effect.flatMap((response) =>
        response.status === 429
          ? Effect.fail(new SlackBusy())
          : Effect.promise(() => response.json()).pipe(
              Effect.flatMap(decodeReply),
              Effect.orDie
            )
      ),
      Effect.retry({
        schedule: busyRetry,
        while: (error) => error._tag === "SlackBusy",
      }),
      Effect.orDie,
      Effect.flatMap((reply) =>
        reply.ok
          ? Effect.succeed(reply)
          : Effect.fail(
              new SlackRefused({ method, error: reply.error ?? "unknown" })
            )
      )
    );

  const paged = <A>(
    method: string,
    params: Record<string, string>,
    pick: (reply: SlackReply) => readonly A[]
  ) =>
    Effect.iterate(
      { cursor: "", items: [] as readonly A[], done: false },
      {
        while: (state) => !state.done,
        body: (state) =>
          Effect.map(
            call(method, {
              ...params,
              limit: String(PAGE),
              cursor: state.cursor,
            }),
            (reply) => {
              const cursor = reply.response_metadata?.next_cursor ?? "";
              return {
                cursor,
                items: [...state.items, ...pick(reply)],
                done: cursor === "",
              };
            }
          ),
      }
    ).pipe(Effect.map((state) => state.items));

  return {
    self: Effect.map(call("auth.test", {}), (reply) => reply.user_id ?? ""),
    memberOf: paged(
      "users.conversations",
      { types: TYPES },
      (reply) => reply.channels ?? []
    ),
    directory: paged(
      "conversations.list",
      { types: TYPES, exclude_archived: "false" },
      (reply) => reply.channels ?? []
    ),
    info: (channel: string) =>
      call("conversations.info", { channel }).pipe(
        Effect.map((reply) => reply.channel ?? null),
        Effect.catchAll((refused) =>
          Effect.succeed(`refused: ${refused.error}`)
        )
      ),
    rosterHas: (channel: string, memberId: string) =>
      paged(
        "conversations.members",
        { channel },
        (reply) => reply.members ?? []
      ).pipe(
        Effect.map((members) => members.includes(memberId)),
        Effect.catchAll((refused) =>
          Effect.succeed(`refused: ${refused.error}`)
        )
      ),
  };
};

export const slackReads = (token: Redacted.Redacted<string>) =>
  Effect.map(slackApi, (api) => readsAt(api, token));
