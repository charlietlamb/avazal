import { describe, expect, test } from "bun:test";
import {
  isValidSignature,
  type SignedRequest,
} from "@avazal/crypto/webhooks/slack-v0";
import { SlackFake, SlackFakeLive } from "@avazal/fakes/slack/slack-fake";
import { AuthTest } from "@avazal/slack/schemas/auth-test";
import {
  ConversationInfo,
  ConversationMembers,
  ConversationOpen,
  ConversationsList,
  EmojiList,
  Empty,
  MessagePage,
  Permalink,
  PostedMessage,
  PresenceInfo,
  ReactionsGet,
  ScheduledList,
  ScheduledPost,
  SearchMessages,
  TeamInfo,
  UpdatedMessage,
  UploadTarget,
  Usergroups,
  UserInfo,
  UsersList,
  ViewResult,
} from "@avazal/slack/schemas/responses";
import { Clock, Effect, Either, Option, Schema } from "effect";

const ALICE = "U0ALICE";
const BOB = "U0BOB";
const GENERAL = "C0GENERAL";

interface Call {
  readonly method: string;
  readonly params: Readonly<Record<string, string>>;
  readonly schema: Schema.Schema.Any;
}

const call = (apiUrl: string, token: string, { method, params }: Call) =>
  Effect.promise(async () => {
    const response = await fetch(`${apiUrl}/${method}`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      body: new URLSearchParams(params),
    });
    return (await response.json()) as { readonly ok: boolean };
  });

const failures = (calls: (posted: string) => readonly Call[]) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const token = yield* fake.grantToken(ALICE);
    const posted = yield* fake.post({
      channel: GENERAL,
      user: ALICE,
      text: "fake schema check",
    });
    const found: string[] = [];
    for (const entry of calls(posted.ts)) {
      const body = yield* call(fake.apiUrl, token, entry);
      const decoded = Schema.decodeUnknownEither(
        entry.schema as Schema.Schema<unknown, unknown>
      )(body);
      if (!body.ok || Either.isLeft(decoded)) {
        found.push(`${entry.method}: ${JSON.stringify(body).slice(0, 300)}`);
      }
    }
    return found;
  }).pipe(Effect.provide(SlackFakeLive), Effect.scoped);

const aMinuteAfter = (ts: string) => String(Math.floor(Number(ts)) + 60);

describe("Slack fake responses", () => {
  test("decode with the Slack client's own schemas", async () => {
    const found = await Effect.runPromise(
      failures((ts): readonly Call[] => [
        { method: "auth.test", params: {}, schema: AuthTest },
        { method: "team.info", params: {}, schema: TeamInfo },
        { method: "users.list", params: {}, schema: UsersList },
        { method: "users.info", params: { user: BOB }, schema: UserInfo },
        {
          method: "users.getPresence",
          params: { user: BOB },
          schema: PresenceInfo,
        },
        {
          method: "conversations.list",
          params: { types: "public_channel,private_channel,mpim,im" },
          schema: ConversationsList,
        },
        {
          method: "conversations.info",
          params: { channel: GENERAL },
          schema: ConversationInfo,
        },
        {
          method: "conversations.history",
          params: { channel: GENERAL },
          schema: MessagePage,
        },
        {
          method: "conversations.replies",
          params: { channel: GENERAL, ts },
          schema: MessagePage,
        },
        {
          method: "reactions.get",
          params: { channel: GENERAL, timestamp: ts, full: "true" },
          schema: ReactionsGet,
        },
        {
          method: "conversations.members",
          params: { channel: GENERAL },
          schema: ConversationMembers,
        },
        {
          method: "conversations.open",
          params: { users: BOB },
          schema: ConversationOpen,
        },
        {
          method: "chat.postMessage",
          params: { channel: GENERAL, text: "hello" },
          schema: PostedMessage,
        },
        {
          method: "chat.update",
          params: { channel: GENERAL, ts, text: "edited" },
          schema: UpdatedMessage,
        },
        {
          method: "chat.getPermalink",
          params: { channel: GENERAL, message_ts: ts },
          schema: Permalink,
        },
        {
          method: "chat.scheduleMessage",
          params: {
            channel: GENERAL,
            text: "later",
            post_at: aMinuteAfter(ts),
          },
          schema: ScheduledPost,
        },
        {
          method: "chat.scheduledMessages.list",
          params: {},
          schema: ScheduledList,
        },
        { method: "emoji.list", params: {}, schema: EmojiList },
        { method: "usergroups.list", params: {}, schema: Usergroups },
        {
          method: "search.messages",
          params: { query: "fake" },
          schema: SearchMessages,
        },
        {
          method: "files.getUploadURLExternal",
          params: { filename: "notes.txt", length: "5" },
          schema: UploadTarget,
        },
      ])
    );
    expect(found).toEqual([]);
  });

  test("sign webhook deliveries the way the Slack client verifies them", async () => {
    const secret = "fake-signing-secret";
    const verdicts = await Effect.runPromise(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const received: SignedRequest[] = [];
        const server = yield* Effect.acquireRelease(
          Effect.sync(() =>
            Bun.serve({
              hostname: "127.0.0.1",
              port: 0,
              fetch: async (request) => {
                received.push({
                  rawBody: await request.text(),
                  signature:
                    request.headers.get("x-slack-signature") ?? undefined,
                  timestamp:
                    request.headers.get("x-slack-request-timestamp") ??
                    undefined,
                });
                return new Response("ok");
              },
            })
          ),
          (running) => Effect.promise(() => running.stop(true))
        );
        yield* fake.deliverTo(`http://127.0.0.1:${server.port}/events`, secret);
        const posted = yield* fake.post({
          channel: GENERAL,
          user: ALICE,
          text: "signed",
        });
        yield* fake.deliver(posted.envelope);
        const now = yield* Clock.currentTimeMillis;
        return received.map((request) =>
          isValidSignature(secret, request, now)
        );
      }).pipe(Effect.provide(SlackFakeLive), Effect.scoped)
    );
    expect(verdicts.length).toBeGreaterThan(0);
    expect(verdicts.every(Boolean)).toBe(true);
  });

  test("bot surface methods decode with the Slack client's own schemas", async () => {
    const found = await Effect.runPromise(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const bot = yield* fake.grantBotToken("A0FAKEAPP", "U0BOT");
        const decoded = <A, I>(
          body: { readonly ok: boolean },
          schema: Schema.Schema<A, I>
        ) =>
          body.ok && Either.isRight(Schema.decodeUnknownEither(schema)(body));
        const home = yield* call(fake.apiUrl, bot, {
          method: "views.publish",
          params: {
            user_id: ALICE,
            view: JSON.stringify({ type: "home", blocks: [] }),
          },
          schema: ViewResult,
        });
        const { triggerId } = yield* fake.deliverInteraction({
          type: "message_action",
          user: { id: ALICE },
        });
        const modal = JSON.stringify({
          type: "modal",
          title: { type: "plain_text", text: "Avazal" },
          blocks: [],
        });
        const opened = yield* call(fake.apiUrl, bot, {
          method: "views.open",
          params: { trigger_id: triggerId, view: modal },
          schema: ViewResult,
        });
        const viewId = Schema.decodeUnknownOption(ViewResult)(opened).pipe(
          Option.map(({ view }) => view.id),
          Option.getOrElse(() => "")
        );
        const updated = yield* call(fake.apiUrl, bot, {
          method: "views.update",
          params: { view_id: viewId, view: modal },
          schema: ViewResult,
        });
        const unfurled = yield* call(fake.apiUrl, bot, {
          method: "chat.unfurl",
          params: {
            channel: GENERAL,
            ts: "1.000001",
            unfurls: JSON.stringify({
              "https://avazal.com/o/lst_1": { blocks: [] },
            }),
          },
          schema: Empty,
        });
        return [
          ["views.publish", decoded(home, ViewResult)],
          ["views.open", decoded(opened, ViewResult)],
          ["views.update", decoded(updated, ViewResult)],
          ["chat.unfurl", decoded(unfurled, Empty)],
        ].filter(([, ok]) => !ok);
      }).pipe(Effect.provide(SlackFakeLive), Effect.scoped)
    );
    expect(found).toEqual([]);
  });
});
