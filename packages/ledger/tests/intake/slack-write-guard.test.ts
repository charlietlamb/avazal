import { expect, test } from "bun:test";
import { Effect, Either, Redacted } from "effect";
import { SlackApi } from "../../src/sources/slack/api/slack-api";
import {
  chatPostMessage,
  conversationsJoin,
} from "../../src/sources/slack/api/slack-methods";
import type { Holder } from "../../src/sources/slack/store/slack-connections";

const holder = (bot: boolean): Holder => ({
  bot,
  slackUserId: bot ? "UBOT" : "UPERSON",
  token: Redacted.make(bot ? "xoxb-bot" : "xoxp-person"),
});

const run = <A, E>(call: Effect.Effect<A, E, SlackApi>) => {
  const methods: string[] = [];
  const api = SlackApi.of({
    call: (request) => {
      methods.push(request.method);
      return Effect.succeed({} as never);
    },
  });
  return Effect.runPromise(
    Effect.either(call).pipe(
      Effect.provideService(SlackApi, api),
      Effect.map((result) => ({ result, methods }))
    )
  );
};

const tagOf = (result: Either.Either<unknown, { readonly _tag: string }>) =>
  Either.isLeft(result) ? result.left._tag : "ok";

test("A personal connection can neither join a channel nor post", async () => {
  const joined = await run(conversationsJoin("src", holder(false), "C1"));
  const posted = await run(
    chatPostMessage("src", holder(false), { channel: "C1", text: "hi" })
  );
  expect([tagOf(joined.result), tagOf(posted.result)]).toEqual([
    "PersonalWriteRefused",
    "PersonalWriteRefused",
  ]);
  expect([...joined.methods, ...posted.methods]).toEqual([]);
});

test("The organization bot connection may join and post", async () => {
  const joined = await run(conversationsJoin("src", holder(true), "C1"));
  const posted = await run(
    chatPostMessage("src", holder(true), { channel: "C1", text: "hi" })
  );
  expect([joined.methods, posted.methods]).toEqual([
    ["conversations.join"],
    ["chat.postMessage"],
  ]);
});
