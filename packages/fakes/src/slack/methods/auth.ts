import { exchangeCode } from "../consent";
import { bearerOf, flagParam, SlackError } from "../http/params";
import { teamJson } from "../messages/render";
import { FAKE_BOT_USER } from "../workspace/bot-events";
import { tokensRevoked } from "../workspace/lifecycle";
import { addUser } from "../workspace/setup";
import { issueToken, nextSequence } from "../workspace/workspace-state";
import { type MethodFamily, userMethod } from "./method";

export const authMethods: MethodFamily = {
  "auth.test": userMethod(({ state }, caller) => {
    const { team, users } = state.workspace;
    return {
      url: `https://${team.domain}.slack.com/`,
      team: team.name,
      user: users.get(caller.userId)?.name ?? caller.userId,
      team_id: team.id,
      user_id: caller.userId,
      ...(caller.appId === undefined ? {} : { bot_id: `B${caller.appId}` }),
      is_enterprise_install: false,
    };
  }),
  "auth.revoke": userMethod(({ state, params, now, emit }, caller) => {
    if (flagParam(params, "test")) {
      return { revoked: false };
    }
    const token = state.workspace.tokens.get(caller.token);
    if (token !== undefined) {
      state.workspace.tokens.set(caller.token, { ...token, revoked: true });
    }
    emit(tokensRevoked(state.workspace, now, caller.userId));
    return { revoked: true };
  }),
  "team.info": userMethod(({ state }) => ({
    team: teamJson(state.workspace.team),
  })),
  "emoji.list": userMethod(({ state, now }) => ({
    emoji: Object.fromEntries(state.workspace.emoji),
    cache_ts: `${Math.floor(now / 1000)}.000000`,
  })),
  "oauth.v2.access": {
    auth: "self",
    run: ({ state, request, params }) => {
      const grant = exchangeCode(state.consent, state.config, request, params);
      const { team } = state.workspace;
      if (
        grant.botScopes.length > 0 &&
        !state.workspace.users.has(FAKE_BOT_USER)
      ) {
        addUser(state.workspace, {
          id: FAKE_BOT_USER,
          name: "avazal",
          realName: "Avazal",
          isBot: true,
        });
      }
      const bot =
        grant.botScopes.length === 0
          ? {}
          : {
              access_token: issueToken(
                state.workspace,
                FAKE_BOT_USER,
                grant.botScopes,
                state.config.apiAppId
              ),
              token_type: "bot",
              scope: grant.botScopes.join(","),
              bot_user_id: FAKE_BOT_USER,
            };
      return {
        ...bot,
        app_id: state.config.apiAppId,
        authed_user: {
          id: grant.userId,
          scope: grant.scopes.join(","),
          access_token: issueToken(state.workspace, grant.userId, grant.scopes),
          token_type: "user",
        },
        team: { id: team.id, name: team.name },
        enterprise: null,
        is_enterprise_install: false,
      };
    },
  },
  "apps.connections.open": {
    auth: "self",
    run: ({ state, request, params, url }) => {
      const token = bearerOf(request, params);
      if (state.config.appToken === undefined || token === undefined) {
        throw new SlackError({ code: "not_authed" });
      }
      if (token !== state.config.appToken) {
        throw new SlackError({ code: "invalid_auth" });
      }
      const ticket = `ticket-${nextSequence(state.workspace)}`;
      state.hub.tickets.add(ticket);
      return {
        url: `ws://${url.host}/socket?ticket=${ticket}&app_id=${state.config.apiAppId}`,
      };
    },
  },
};
