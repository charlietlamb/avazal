import { expect, test } from "bun:test";
import { SlackFake, SlackFakeLive } from "@avazal/fakes/slack/slack-fake";
import { AuthTest } from "@avazal/slack/schemas/auth-test";
import {
  ConversationsList,
  MessagePage,
  TeamInfo,
  UserInfo,
  UsersList,
} from "@avazal/slack/schemas/responses";
import { Effect, type Schema } from "effect";
import { compare, type Drift, report } from "./compare";

const realToken = process.env.SLACK_JIMBOB_TOKEN;
const realChannel = process.env.SLACK_PARITY_CHANNEL ?? "C0CBU6N0XKK";
const SLACK_API = "https://slack.com/api";

interface Side {
  readonly api: string;
  readonly channel: string;
  readonly token: string;
}

const call = async (
  side: Side,
  method: string,
  params: Record<string, string> = {}
) => {
  const response = await fetch(`${side.api}/${method}`, {
    method: "POST",
    headers: { authorization: `Bearer ${side.token}` },
    body: new URLSearchParams(params),
  });
  const body = (await response.json()) as { ok: boolean; error?: string };
  if (!body.ok) {
    throw new Error(`${method} failed: ${body.error}`);
  }
  return body;
};

const methods = (user: string, channel: string) =>
  [
    ["auth.test", AuthTest, {}],
    ["team.info", TeamInfo, {}],
    ["users.info", UserInfo, { user }],
    ["users.list", UsersList, { limit: "5" }],
    [
      "conversations.list",
      ConversationsList,
      { limit: "5", types: "public_channel" },
    ],
    ["conversations.history", MessagePage, { channel, limit: "5" }],
  ] as const satisfies readonly (readonly [
    string,
    Schema.Schema.Any,
    Record<string, string>,
  ])[];

const userOf = async (side: Side) =>
  ((await call(side, "auth.test")) as unknown as { user_id: string }).user_id;

test.skipIf(!realToken)(
  "the Slack fake matches the real Web API the app decodes",
  async () => {
    const real: Side = {
      api: SLACK_API,
      token: realToken ?? "",
      channel: realChannel,
    };
    const drifts: Drift[] = await Effect.runPromise(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* fake.grantToken("U0ALICE", [
          "channels:history",
          "channels:read",
          "users:read",
          "team:read",
        ]);
        return yield* Effect.promise(async () => {
          const fakeSide: Side = { api: fake.apiUrl, token, channel: "" };
          const listed = (await call(fakeSide, "conversations.list", {
            types: "public_channel",
          })) as unknown as {
            channels: { id: string }[];
          };
          const fakeWithChannel = {
            ...fakeSide,
            channel: listed.channels[0]?.id ?? "",
          };
          const realMethods = methods(await userOf(real), real.channel);
          const fakeMethods = methods(
            await userOf(fakeWithChannel),
            fakeWithChannel.channel
          );
          const results: Drift[] = [];
          for (const [index, [name, schema, params]] of realMethods.entries()) {
            results.push(
              compare(
                `slack ${name}`,
                schema as Schema.Schema<unknown, unknown>,
                await call(real, name, params),
                await call(
                  fakeWithChannel,
                  name,
                  fakeMethods[index]?.[2] ?? params
                )
              )
            );
          }
          return results;
        });
      }).pipe(Effect.provide(SlackFakeLive), Effect.scoped)
    );
    report(drifts);
    expect(
      drifts.filter(
        (drift) => drift.realDecodes !== null || drift.fakeDecodes !== null
      )
    ).toEqual([]);
  }
);
