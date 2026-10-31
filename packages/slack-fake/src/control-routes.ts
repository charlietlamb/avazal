import { Effect, Schema } from "effect";
import type { SlackFakeOperations } from "./operations-shape";

const UserInput = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  realName: Schema.String,
  displayName: Schema.optional(Schema.String),
  email: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
  tz: Schema.optional(Schema.String),
  isAdmin: Schema.optional(Schema.Boolean),
  isBot: Schema.optional(Schema.Boolean),
  isGuest: Schema.optional(Schema.Boolean),
  deleted: Schema.optional(Schema.Boolean),
});

const ConversationInput = Schema.Struct({
  id: Schema.String,
  kind: Schema.Literal("public_channel", "private_channel", "im", "mpim"),
  members: Schema.Array(Schema.String),
  name: Schema.optional(Schema.String),
  topic: Schema.optional(Schema.String),
  purpose: Schema.optional(Schema.String),
  isGeneral: Schema.optional(Schema.Boolean),
  archived: Schema.optional(Schema.Boolean),
  creator: Schema.optional(Schema.String),
});

const PostInput = Schema.Struct({
  channel: Schema.String,
  user: Schema.String,
  text: Schema.String,
  threadTs: Schema.optional(Schema.String),
  broadcast: Schema.optional(Schema.Boolean),
});

const SeedInput = Schema.Struct({
  users: Schema.optionalWith(Schema.Array(UserInput), { default: () => [] }),
  conversations: Schema.optionalWith(Schema.Array(ConversationInput), {
    default: () => [],
  }),
  messages: Schema.optionalWith(Schema.Array(PostInput), { default: () => [] }),
  emoji: Schema.optionalWith(
    Schema.Record({ key: Schema.String, value: Schema.String }),
    { default: () => ({}) }
  ),
});

const RateLimitInput = Schema.Struct({
  method: Schema.String,
  retryAfterSeconds: Schema.Number,
  calls: Schema.optional(Schema.Number),
});

const RevokeInput = Schema.Struct({ userId: Schema.String });

const control =
  <A, I, B>(schema: Schema.Schema<A, I>, run: (input: A) => Effect.Effect<B>) =>
  (body: unknown) =>
    Effect.flatMap(Schema.decodeUnknown(schema)(body), run).pipe(
      Effect.map((result) => ({ ok: true, result })),
      Effect.catchTag("ParseError", (error) =>
        Effect.succeed({ ok: false, error: error.message })
      )
    );

export const controlRoutes = (
  operations: SlackFakeOperations
): ReadonlyMap<string, (body: unknown) => Effect.Effect<unknown>> =>
  new Map(
    Object.entries({
      seed: control(SeedInput, (seed) =>
        Effect.gen(function* () {
          yield* Effect.forEach(seed.users, operations.addUser);
          yield* Effect.forEach(seed.conversations, operations.addConversation);
          yield* Effect.forEach(Object.entries(seed.emoji), ([name, url]) =>
            operations.addEmoji(name, url)
          );
          return yield* Effect.forEach(seed.messages, (message) =>
            Effect.map(operations.post(message), ({ channel, ts }) => ({
              channel,
              ts,
            }))
          );
        })
      ),
      "rate-limit": control(RateLimitInput, (input) =>
        operations.rateLimit(
          input.method,
          `${input.retryAfterSeconds} seconds`,
          input.calls === undefined ? {} : { calls: input.calls }
        )
      ),
      revoke: control(RevokeInput, (input) => operations.revoke(input.userId)),
      uninstall: control(Schema.Struct({}), () => operations.uninstall()),
      "lists-plan": control(
        Schema.Struct({ plan: Schema.Literal("free", "paid") }),
        (input) => operations.surfaces.setListsAllowed(input.plan === "paid")
      ),
      post: control(PostInput, (input) =>
        Effect.map(operations.post(input), ({ channel, ts, message }) => ({
          channel,
          ts,
          message,
        }))
      ),
    })
  );
