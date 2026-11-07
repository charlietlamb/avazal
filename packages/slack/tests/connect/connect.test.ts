import { expect, test } from "bun:test";
import type { ConnectCredentials } from "@avazal/chat/ports/chat-provider-types";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Either, Redacted, Schema } from "effect";
import { makeSlackConnect } from "../../src/provider/writes/slack-connect";
import type { SlackWireShape } from "../../src/transport/wire";

const credentials: ConnectCredentials = {
  botToken: Redacted.make("fixture-bot"),
  actorToken: Redacted.make("fixture-user"),
  teamId: ExternalId.make("T1"),
  actorId: ExternalId.make("U1"),
  installerId: ExternalId.make("U2"),
  scopes: ["conversations.connect:write", "conversations.connect:manage"],
};
const setup = (
  options: {
    wrongTeam?: boolean;
    admin?: boolean;
    acceptances?: readonly unknown[];
    expires?: number;
  } = {}
) => {
  const requests: { method: string; params: unknown }[] = [];
  const call: SlackWireShape["call"] = (method, params, schema, caller) =>
    Effect.gen(function* () {
      requests.push({ method, params });
      const bot = Redacted.value(caller.token) === "fixture-bot";
      const responses: Record<string, unknown> = {
        "auth.test": {
          team_id: options.wrongTeam && bot ? "T2" : "T1",
          user_id: bot ? "UB" : "U1",
          ...(bot ? { bot_id: "B1" } : {}),
        },
        "users.info": {
          user: {
            id: params.user,
            team_id: "T1",
            is_admin: options.admin ?? true,
          },
        },
        "conversations.listConnectInvites": {
          invites: [
            {
              direction: "incoming",
              status: "sent",
              invite: {
                id: "I1",
                date_invalid: options.expires,
                inviting_team: { id: "T2", name: "Partner" },
              },
              channel: { id: "C1", name: "channel" },
              acceptances: options.acceptances,
            },
          ],
          response_metadata: { next_cursor: "next" },
        },
      };
      const response = responses[method] ?? {
        invite_id: "I1",
        channel_id: "C1",
      };
      return yield* Schema.decodeUnknown(schema)(response).pipe(Effect.orDie);
    });
  return { api: makeSlackConnect({ call }), requests };
};

test("Connect blocks wrong-team bot and nonadmin before mutations", async () => {
  for (const options of [{ wrongTeam: true }, { admin: false }]) {
    const { api, requests } = setup(options);
    const result = await Effect.runPromise(
      Effect.either(
        api.connectWrite(credentials, {
          _tag: "Approve",
          inviteId: ExternalId.make("I1"),
        })
      )
    );
    expect(Either.isLeft(result) && result.left._tag).toBe("Rejected");
    expect(
      requests.some(
        (request) => request.method === "conversations.approveSharedInvite"
      )
    ).toBe(false);
  }
});
test("Connect fresh scope denial does not dispatch any request", async () => {
  const { api, requests } = setup();
  const result = await Effect.runPromise(
    Effect.either(api.connectInvites({ ...credentials, scopes: [] }))
  );
  expect(Either.isLeft(result) && result.left._tag).toBe("Rejected");
  expect(
    Either.isLeft(result) &&
      result.left._tag === "Rejected" &&
      result.left.recovery
  ).toBe("reconnectSlackConnect");
  expect(requests).toEqual([]);
});
test("Connect listing validates both roles and returns pagination explicitly", async () => {
  const { api, requests } = setup();
  const result = await Effect.runPromise(
    api.connectInvites(credentials, "before")
  );
  expect(result.nextCursor).toBe("next");
  expect(result.invites[0]?.invitingTeamName).toBe("Partner");
  expect(
    requests
      .filter((request) => request.method === "users.info")
      .map((request) => request.params)
  ).toEqual([{ user: "U1" }, { user: "U2" }]);
  expect(requests.at(-1)).toEqual({
    method: "conversations.listConnectInvites",
    params: { team_id: "T1", count: 100, cursor: "before" },
  });
});
test("Connect acceptance explicitly refuses starting a free trial", async () => {
  const { api, requests } = setup();
  const result = await Effect.runPromise(
    api.connectWrite(credentials, {
      _tag: "Accept",
      inviteId: ExternalId.make("I1"),
      channelName: "partner",
      isPrivate: true,
    })
  );
  expect(result.state).toBe("accepted");
  expect(requests.at(-1)).toEqual({
    method: "conversations.acceptSharedInvite",
    params: {
      invite_id: "I1",
      channel_name: "partner",
      is_private: true,
      team_id: "T1",
      free_trial_accepted: false,
    },
  });
});

test("Connect exposes only unreviewed current-team approvals and separates acceptance", async () => {
  const team = { id: ExternalId.make("T1"), name: "Ours" };
  const accepted = {
    approval_status: "pending_approval",
    accepting_team: team,
  };
  const listed = await Effect.runPromise(
    setup({
      acceptances: [
        accepted,
        { ...accepted, accepting_team: { id: "T3", name: "Other" } },
      ],
    }).api.connectInvites(credentials)
  );
  expect(listed.invites[0]?.canAccept).toBe(false);
  expect(listed.invites[0]?.pendingTeams).toEqual([team]);
  const reviewed = await Effect.runPromise(
    setup({
      acceptances: [
        {
          ...accepted,
          reviews: [{ type: "approval", reviewing_team: { id: "T1" } }],
        },
      ],
    }).api.connectInvites(credentials)
  );
  expect(reviewed.invites[0]?.pendingTeams).toEqual([]);
  const expired = await Effect.runPromise(
    setup({ expires: 1 }).api.connectInvites(credentials)
  );
  expect(expired.invites[0]?.canAccept).toBe(false);
  const readOnly = await Effect.runPromise(
    setup().api.connectInvites({
      ...credentials,
      scopes: ["conversations.connect:manage"],
    })
  );
  expect(readOnly.canInvite).toBe(false);
});
