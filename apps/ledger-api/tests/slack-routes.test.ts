import { expect, test } from "bun:test";
import type { Credential } from "@avazal/ledger/api/caller";
import { SignatureRejected } from "@avazal/ledger/intake/intake-errors";
import { KeyRequired } from "@avazal/ledger/schema/api-errors";
import { StoreUnavailable } from "@avazal/ledger/schema/errors";
import { OrganizationId } from "@avazal/ledger/schema/ids";
import { personOf } from "@avazal/ledger/schema/person-of";
import type { Role } from "@avazal/ledger/schema/settings";
import {
  appManifest,
  BOT_EVENTS,
  BOT_SCOPES,
  CALLBACK_PATH,
  EVENTS_PATH,
  INSTALL_PATH,
  INTERACTIONS_PATH,
} from "@avazal/ledger/sources/slack/app-manifest";
import {
  SlackDoor,
  type SlackReply,
} from "@avazal/ledger/sources/slack/door/slack-door";
import {
  SlackOAuth,
  StateRejected,
} from "@avazal/ledger/sources/slack/install/slack-oauth";
import {
  ChooseForbidden,
  SlackActors,
} from "@avazal/ledger/sources/slack/targets/choice";
import { SlackTargets } from "@avazal/ledger/sources/slack/targets/slack-targets";
import { HttpApp } from "@effect/platform";
import { Effect, Layer, Option } from "effect";
import { Callers } from "../src/auth/callers";
import { slackRoutes } from "../src/routes/slack";
import {
  CHANNELS_LIST_PATH,
  CHANNELS_SET_PATH,
} from "../src/routes/slack-channels";

const CALLERS: Record<
  string,
  { readonly role: Role; readonly credential: Credential }
> = {
  avl_at_good: { role: "admin", credential: "oauth" },
  avl_at_member: { role: "member", credential: "key" },
  avl_run: { role: "admin", credential: "run" },
};

const challenge = Effect.succeed({
  _tag: "challenge",
  challenge: "abc",
} as const);
const accepted = Effect.succeed({ _tag: "ack", outcome: "accepted" } as const);

const door = (
  events: Effect.Effect<SlackReply, SignatureRejected | StoreUnavailable>
) =>
  Layer.succeed(SlackDoor, {
    events: () => events,
    interactions: () =>
      Effect.succeed({ _tag: "ack", outcome: "handled" } as const),
  });

const handlerOf = (doorLayer: ReturnType<typeof door>) => {
  const layer = Layer.mergeAll(
    doorLayer,
    Layer.succeed(SlackOAuth, {
      start: (org, admin) =>
        Effect.succeed(
          `https://slack.test/authorize?org=${org}&admin=${admin}`
        ),
      callback: () => Effect.fail(new StateRejected({ hint: "again" })),
    }),
    Layer.succeed(Callers, {
      resolve: (headers) =>
        Option.match(
          Option.fromNullable(
            CALLERS[headers.get("authorization")?.slice("Bearer ".length) ?? ""]
          ),
          {
            onNone: () => Effect.fail(new KeyRequired({ hint: "sign in" })),
            onSome: ({ role, credential }) =>
              Effect.succeed({
                orgId: OrganizationId.make("org_1"),
                principal: "usr_1",
                person: personOf("usr_1"),
                role,
                credential,
                scopes: ["ledger:write" as const],
              }),
          }
        ),
    }),
    Layer.succeed(SlackActors, {
      fromSlack: () => Effect.succeed(Option.none()),
      fromUser: (_org, user) =>
        Effect.succeed(
          user === "usr_1"
            ? Option.some({
                userId: "usr_1",
                label: "@one",
                role: "member" as const,
              })
            : Option.none()
        ),
    }),
    Layer.succeed(SlackTargets, {
      list: () =>
        Effect.succeed({ items: [], estimates: {}, nextCursor: undefined }),
      choose: (_org, _source, actor) =>
        actor.role === "admin"
          ? Effect.void
          : Effect.fail(new ChooseForbidden({ hint: "admins only" })),
      deselect: () => Effect.void,
      setMembersMayChoose: () => Effect.void,
    })
  );
  return HttpApp.toWebHandlerLayer(slackRoutes, layer).handler;
};

const call = async (
  handler: ReturnType<typeof handlerOf>,
  path: string,
  init: RequestInit = {}
) => {
  const response = await handler(
    new Request(`http://ledger.test${path}`, { method: "POST", ...init })
  );
  return [response.status, await response.json()] as const;
};

test("the Slack doors answer the challenge, 202, 401 and 503", async () => {
  expect(
    await call(handlerOf(door(challenge)), EVENTS_PATH, { body: "{}" })
  ).toEqual([200, { challenge: "abc" }]);
  expect(
    await call(handlerOf(door(accepted)), EVENTS_PATH, { body: "{}" })
  ).toEqual([202, {}]);
  expect(
    (
      await call(
        handlerOf(
          door(Effect.fail(new SignatureRejected({ reason: "signature" })))
        ),
        EVENTS_PATH,
        { body: "{}" }
      )
    )[0]
  ).toBe(401);
  expect(
    (
      await call(
        handlerOf(door(Effect.fail(new StoreUnavailable({ hint: "retry" })))),
        EVENTS_PATH,
        { body: "{}" }
      )
    )[0]
  ).toBe(503);
  expect(
    (
      await call(handlerOf(door(accepted)), INTERACTIONS_PATH, {
        body: "payload=%7B%7D",
      })
    )[0]
  ).toBe(200);
});

test("the install start needs an admin ledger:write token and the callback refuses a forged state", async () => {
  const handler = handlerOf(door(accepted));
  expect((await call(handler, INSTALL_PATH))[0]).toBe(401);
  expect(
    await call(handler, INSTALL_PATH, {
      headers: { authorization: "Bearer avl_at_good" },
    })
  ).toEqual([
    200,
    { url: "https://slack.test/authorize?org=org_1&admin=usr_1" },
  ]);
  expect(
    await call(handler, INSTALL_PATH, {
      headers: { authorization: "Bearer avl_at_member" },
    })
  ).toEqual([403, { error: "forbidden", hint: "Needs an org admin" }]);
  const run = await call(handler, INSTALL_PATH, {
    headers: { authorization: "Bearer avl_run" },
  });
  expect([run[0], run[1]._tag]).toEqual([403, "CredentialRefused"]);
  const callback = await handler(
    new Request(`http://ledger.test${CALLBACK_PATH}?code=c&state=forged`)
  );
  expect(callback.status).toBe(400);
});

test("the manifest sets exactly the six bot scopes and the bot events, with URLs on the API origin", () => {
  const origin = "https://abc123.eu-west-2.awsapprunner.com";
  const manifest = appManifest(new URL(origin), "Avazal Ledger (staging)");
  expect(manifest.display_information.name).toBe("Avazal Ledger (staging)");
  expect(manifest.oauth_config.scopes.bot).toEqual([...BOT_SCOPES]);
  expect(manifest.settings.event_subscriptions.bot_events).toEqual([
    ...BOT_EVENTS,
  ]);
  expect(manifest.features.app_home).toMatchObject({
    home_tab_enabled: true,
    messages_tab_enabled: false,
  });
  expect(manifest.settings.interactivity).toEqual({
    is_enabled: true,
    request_url: `${origin}${INTERACTIONS_PATH}`,
  });
  expect(manifest.settings.event_subscriptions.request_url).toBe(
    `${origin}${EVENTS_PATH}`
  );
  expect(manifest.oauth_config.redirect_urls).toEqual([
    `${origin}${CALLBACK_PATH}`,
  ]);
  expect(manifest.settings.token_rotation_enabled).toBe(false);
});

test("the channel routes need ledger:write and refuse a member when only admins may choose", async () => {
  const handler = handlerOf(door(accepted));
  const headers = { authorization: "Bearer avl_at_good" };
  const body = (selected: boolean) =>
    JSON.stringify({ sourceId: "src_1", channel: "C1", selected });
  expect((await call(handler, CHANNELS_LIST_PATH, { body: "{}" }))[0]).toBe(
    401
  );
  expect(
    await call(handler, CHANNELS_LIST_PATH, {
      headers,
      body: JSON.stringify({ sourceId: "src_1" }),
    })
  ).toEqual([200, { items: [], estimates: {} }]);
  expect(
    (await call(handler, CHANNELS_SET_PATH, { headers, body: body(true) }))[0]
  ).toBe(403);
  expect(
    await call(handler, CHANNELS_SET_PATH, { headers, body: body(false) })
  ).toEqual([200, {}]);
});
