import { exchangeCode } from "../consent";
import { SlackError } from "../http/params";
import { idToken, openIdClaims } from "../openid";
import { issueToken } from "../workspace/workspace-state";
import { type MethodFamily, userMethod } from "./method";

export const openIdMethods: MethodFamily = {
  "openid.connect.token": {
    auth: "self",
    run: ({ state, request, params, url, now }) => {
      const grant = exchangeCode(
        state.consent,
        state.config,
        request,
        params,
        "openid"
      );
      return {
        access_token: issueToken(state.workspace, grant.userId, grant.scopes),
        token_type: "Bearer",
        id_token: idToken(state, url.origin, grant.userId, grant.nonce, now),
      };
    },
  },
  "openid.connect.userInfo": userMethod(({ state }, caller) => {
    const scopes = state.workspace.tokens.get(caller.token)?.scopes ?? [];
    if (!scopes.includes("openid")) {
      throw new SlackError({ code: "missing_scope" });
    }
    return openIdClaims(state, caller.userId);
  }),
};
