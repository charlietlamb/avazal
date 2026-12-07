import { expect, test } from "bun:test";
import type { Credential } from "@avazal/ledger/api/caller";
import { SignatureRejected } from "@avazal/ledger/intake/intake-errors";
import { KeyRequired } from "@avazal/ledger/schema/api-errors";
import { StoreUnavailable } from "@avazal/ledger/schema/errors";
import { OrganizationId, SourceId } from "@avazal/ledger/schema/ids";
import { personOf } from "@avazal/ledger/schema/person-of";
import type { Role } from "@avazal/ledger/schema/settings";
import {
  SlackDoor,
  type SlackReply,
} from "@avazal/ledger/sources/slack/door/slack-door";
import {
  SlackOAuth,
  StateRejected,
  WorkspaceClaimed,
} from "@avazal/ledger/sources/slack/install/slack-oauth";
import { SlackApp } from "@avazal/ledger/sources/slack/slack-app";
import { EVENTS_PATH } from "@avazal/ledger/sources/slack/slack-scopes";
import {
  ChooseForbidden,
  SlackActors,
} from "@avazal/ledger/sources/slack/targets/choice";
import { SlackTargets } from "@avazal/ledger/sources/slack/targets/slack-targets";
import { HttpApp, HttpServerRequest } from "@effect/platform";
import { Effect, Layer, Option, Redacted } from "effect";
import { Callers } from "../src/auth/callers";
import {
  SLACK_CALLBACK_PATH,
  SLACK_START_PATH,
  slackRoutes,
} from "../src/routes/slack";
import {
  CHANNELS_LIST_PATH,
  CHANNELS_SAVE_PATH,
} from "../src/routes/slack-channels";

const CALLERS: Record<
  string,
  { readonly role: Role; readonly credential: Credential }
> = {
  avl_at_good: { role: "admin", credential: "oauth" },
  avl_session: { role: "admin", credential: "session" },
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
    read: Effect.map(HttpServerRequest.HttpServerRequest, (request) => ({
      body: new Uint8Array(),
      headers: request.headers,
    })),
    events: () => events,
  });

const handlerOf = (doorLayer: ReturnType<typeof door>) => {
  const layer = Layer.mergeAll(
    doorLayer,
    Layer.succeed(SlackOAuth, {
      start: (org, admin) =>
        Effect.succeed(
          `https://slack.test/authorize?org=${org}&admin=${admin}`
        ),
      callback: ({ state }) => {
        if (state === "good") {
          return Effect.succeed({
            orgId: "org_1",
            sourceId: SourceId.make("src_1"),
            reinstall: false,
          });
        }
        return state === "claimed"
          ? Effect.fail(new WorkspaceClaimed({ hint: "taken" }))
          : Effect.fail(new StateRejected({ hint: "again" }));
      },
    }),
    Layer.succeed(SlackApp, {
      clientId: "client",
      clientSecret: Redacted.make("secret"),
      redirectUri: `https://www.avazal.test${SLACK_CALLBACK_PATH}`,
      signingSecrets: [],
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
      save: (_org, _source, actor, channels) =>
        channels.length === 0 || actor.role === "admin"
          ? Effect.void
          : Effect.fail(new ChooseForbidden({ hint: "admins only" })),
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
});

test("the install start needs a signed-in admin session", async () => {
  const handler = handlerOf(door(accepted));
  const as = (token: string) => ({
    headers: { authorization: `Bearer ${token}` },
  });
  expect((await call(handler, SLACK_START_PATH))[0]).toBe(401);
  expect(await call(handler, SLACK_START_PATH, as("avl_session"))).toEqual([
    200,
    { url: "https://slack.test/authorize?org=org_1&admin=usr_1" },
  ]);
  expect(await call(handler, SLACK_START_PATH, as("avl_at_good"))).toEqual([
    403,
    { error: "session_admin_required" },
  ]);
  expect(await call(handler, SLACK_START_PATH, as("avl_at_member"))).toEqual([
    403,
    { error: "forbidden", hint: "Needs an org admin" },
  ]);
  const run = await call(handler, SLACK_START_PATH, as("avl_run"));
  expect([run[0], run[1]._tag]).toEqual([403, "CredentialRefused"]);
});

test("the callback returns to Sources with the install result", async () => {
  const handler = handlerOf(door(accepted));
  const land = async (query: string, token = "avl_session") => {
    const response = await handler(
      new Request(`http://ledger.test${SLACK_CALLBACK_PATH}?${query}`, {
        headers: { authorization: `Bearer ${token}` },
      })
    );
    return [response.status, response.headers.get("location")] as const;
  };
  const sources = (result: string) =>
    [302, `https://www.avazal.test/sources?slack=${result}`] as const;
  expect(await land("code=c&state=good")).toEqual([
    302,
    "https://www.avazal.test/sources?slack=connected&source=src_1",
  ]);
  expect(await land("code=c&state=claimed")).toEqual(sources("conflict"));
  expect(await land("code=c&state=forged")).toEqual(sources("failed"));
  expect(await land("code=c&state=good", "avl_at_good")).toEqual(
    sources("failed")
  );
  expect(await land("error=access_denied&state=good")).toEqual(
    sources("cancelled")
  );
});

test("the channel routes need ledger:write and refuse a member when only admins may choose", async () => {
  const handler = handlerOf(door(accepted));
  const headers = { authorization: "Bearer avl_at_good" };
  const body = (channels: readonly string[]) =>
    JSON.stringify({ sourceId: "src_1", channels });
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
    (
      await call(handler, CHANNELS_SAVE_PATH, { headers, body: body(["C1"]) })
    )[0]
  ).toBe(403);
  expect(
    await call(handler, CHANNELS_SAVE_PATH, { headers, body: body([]) })
  ).toEqual([200, {}]);
});
