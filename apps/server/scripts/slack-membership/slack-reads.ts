import { Data, Duration, Effect, Redacted, Schedule } from "effect";

const SLACK_API = process.env.SLACK_API_URL ?? "https://slack.com/api";
const PAGE = 200;
const TYPES = "public_channel,private_channel";

export interface SlackChannel {
  readonly connected_team_ids?: readonly string[];
  readonly context_team_id?: string;
  readonly conversation_host_id?: string;
  readonly id: string;
  readonly is_archived?: boolean;
  readonly is_ext_shared?: boolean;
  readonly is_frozen?: boolean;
  readonly is_member?: boolean;
  readonly is_open?: boolean;
  readonly is_org_shared?: boolean;
  readonly is_pending_ext_shared?: boolean;
  readonly is_private?: boolean;
  readonly is_shared?: boolean;
  readonly last_read?: string;
  readonly name?: string;
  readonly pending_connected_team_ids?: readonly string[];
}

interface SlackReply {
  readonly channel?: SlackChannel;
  readonly channels?: readonly SlackChannel[];
  readonly error?: string;
  readonly members?: readonly string[];
  readonly ok: boolean;
  readonly response_metadata?: { readonly next_cursor?: string };
  readonly user_id?: string;
}

class SlackRefused extends Data.TaggedError("SlackRefused")<{
  readonly error: string;
  readonly method: string;
}> {}

class SlackBusy extends Data.TaggedError("SlackBusy") {}

const busyRetry = Schedule.spaced(Duration.seconds(15)).pipe(
  Schedule.intersect(Schedule.recurs(8))
);

export const slackReads = (token: Redacted.Redacted<string>) => {
  const call = (method: string, params: Record<string, string>) =>
    Effect.tryPromise(() =>
      fetch(`${SLACK_API}/${method}`, {
        method: "POST",
        headers: { authorization: `Bearer ${Redacted.value(token)}` },
        body: new URLSearchParams(params),
      })
    ).pipe(
      Effect.orDie,
      Effect.flatMap((response) =>
        response.status === 429
          ? Effect.fail(new SlackBusy())
          : Effect.promise(() => response.json() as Promise<SlackReply>)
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
