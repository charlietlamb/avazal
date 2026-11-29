import { createSign, generateKeyPairSync, type KeyObject } from "node:crypto";
import type { FakeState } from "./fake-state";
import { SlackError } from "./http/params";
import type { JsonObject } from "./workspace/workspace-state";

export const OPENID_AUTHORIZE_PATH = "/openid/connect/authorize";
export const OPENID_DISCOVERY_PATH = "/.well-known/openid-configuration";
export const OPENID_KEYS_PATH = "/openid/connect/keys";

const KEY_ID = "fake-slack-openid";
const ID_TOKEN_TTL_SECONDS = 3600;

interface SigningKey {
  readonly privateKey: KeyObject;
  readonly publicJwk: JsonObject;
}

let signingKey: SigningKey | undefined;

const keyOf = (): SigningKey => {
  if (signingKey === undefined) {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
    });
    const { kty, n, e } = publicKey.export({ format: "jwk" });
    signingKey = {
      privateKey,
      publicJwk: { kty, n, e, kid: KEY_ID, alg: "RS256", use: "sig" },
    };
  }
  return signingKey;
};

const segment = (value: JsonObject) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const signed = (claims: JsonObject) => {
  const input = `${segment({ alg: "RS256", typ: "JWT", kid: KEY_ID })}.${segment(claims)}`;
  const signature = createSign("RSA-SHA256")
    .update(input)
    .sign(keyOf().privateKey)
    .toString("base64url");
  return `${input}.${signature}`;
};

export const openIdDiscovery = (origin: string): JsonObject => ({
  issuer: origin,
  authorization_endpoint: `${origin}${OPENID_AUTHORIZE_PATH}`,
  token_endpoint: `${origin}/api/openid.connect.token`,
  userinfo_endpoint: `${origin}/api/openid.connect.userInfo`,
  jwks_uri: `${origin}${OPENID_KEYS_PATH}`,
  scopes_supported: ["openid", "profile", "email"],
  response_types_supported: ["code"],
  response_modes_supported: ["form_post"],
  grant_types_supported: ["authorization_code"],
  subject_types_supported: ["public"],
  id_token_signing_alg_values_supported: ["RS256"],
  claims_supported: ["sub", "auth_time", "iss"],
  claims_parameter_supported: false,
  request_parameter_supported: false,
  request_uri_parameter_supported: true,
  token_endpoint_auth_methods_supported: [
    "client_secret_post",
    "client_secret_basic",
  ],
});

export const openIdKeys = (): JsonObject => ({ keys: [keyOf().publicJwk] });

export const openIdClaims = (state: FakeState, userId: string): JsonObject => {
  const { team } = state.workspace;
  const user = state.workspace.users.get(userId);
  if (user === undefined) {
    throw new SlackError({ code: "user_not_found" });
  }
  const profile = user.profile ?? {};
  const realName = String(profile.real_name ?? user.name);
  return {
    sub: user.id,
    "https://slack.com/user_id": user.id,
    "https://slack.com/team_id": String(user.team_id ?? team.id),
    "https://slack.com/team_name": team.name,
    "https://slack.com/team_domain": team.domain,
    email: String(profile.email ?? `${user.name}@${team.domain}.test`),
    email_verified: user.is_email_confirmed !== false,
    name: realName,
    picture: String(profile.image_192 ?? ""),
    given_name: String(profile.first_name ?? realName),
    family_name: String(profile.last_name ?? ""),
    locale: "en-US",
  };
};

export const idToken = (
  state: FakeState,
  origin: string,
  userId: string,
  nonce: string | undefined,
  now: number
) => {
  const issuedAt = Math.floor(now / 1000);
  return signed({
    iss: origin,
    aud: state.config.clientId,
    iat: issuedAt,
    auth_time: issuedAt,
    exp: issuedAt + ID_TOKEN_TTL_SECONDS,
    ...(nonce === undefined ? {} : { nonce }),
    ...openIdClaims(state, userId),
  });
};
