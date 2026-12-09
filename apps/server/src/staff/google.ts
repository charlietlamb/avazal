import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Redacted, Schema } from "effect";
import { createRemoteJWKSet, type JWTVerifyGetKey, jwtVerify } from "jose";
import { CALLBACK, STAFF_ORIGIN, type StaffConfig } from "./config";
import { cookieValue, hostCookie } from "./session";

export const GOOGLE_ISSUER = "https://accounts.google.com";
const GOOGLE_KEYS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs")
);
const REDIRECT_URI = STAFF_ORIGIN + CALLBACK;
const FLOW = "__Host-avazal-staff-flow";
const DOMAIN = "avazal.com";
const STAFF_EMAIL = /^[^@\s]+@avazal\.com$/i;
const TokenResponse = Schema.decodeUnknownSync(
  Schema.Struct({ id_token: Schema.String })
);
const random = () => randomBytes(32).toString("base64url");

export const clearFlow = () => hostCookie(FLOW, "", 0);

export const startGoogleSignIn = (config: StaffConfig) => {
  const state = random();
  const nonce = random();
  const verifier = random();
  const url = new URL("/o/oauth2/v2/auth", GOOGLE_ISSUER);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    scope: "openid email",
    hd: DOMAIN,
    state,
    nonce,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  }).toString();
  return {
    location: url.href,
    cookie: hostCookie(FLOW, [state, nonce, verifier].join("."), 300),
  };
};

export const verifiedGoogleSubject = async (
  config: StaffConfig,
  token: string,
  nonce: string,
  now: Date,
  keys: JWTVerifyGetKey = GOOGLE_KEYS
) => {
  const { payload } = await jwtVerify(token, keys, {
    issuer: [GOOGLE_ISSUER, "accounts.google.com"],
    audience: config.clientId,
    algorithms: ["RS256"],
    requiredClaims: [
      "sub",
      "iat",
      "exp",
      "nonce",
      "hd",
      "email",
      "email_verified",
    ],
    maxTokenAge: "5 minutes",
    currentDate: now,
  });
  if (
    payload.nonce === nonce &&
    (payload.azp === undefined || payload.azp === config.clientId) &&
    payload.hd === DOMAIN &&
    payload.email_verified === true &&
    typeof payload.email === "string" &&
    STAFF_EMAIL.test(payload.email) &&
    typeof payload.sub === "string" &&
    config.allowed.has(payload.sub)
  ) {
    return payload.sub;
  }
  return;
};

const flowPattern = /^[\w-]{43}$/;

export const finishGoogleSignIn = async (
  config: StaffConfig,
  request: Request,
  currentTime: () => Date
) => {
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  const returned = params.get("state");
  const [state, nonce, verifier, extra] =
    cookieValue(request, FLOW)?.split(".") ?? [];
  if (
    !code ||
    code.length > 2048 ||
    !returned ||
    !state ||
    !nonce ||
    !verifier ||
    extra ||
    ![returned, state, nonce, verifier].every((part) =>
      flowPattern.test(part)
    ) ||
    !timingSafeEqual(Buffer.from(returned), Buffer.from(state))
  ) {
    return;
  }
  const subject = await exchangeCode(
    config,
    code,
    nonce,
    verifier,
    currentTime
  ).catch(() => undefined);
  return { subject };
};

const exchangeCode = async (
  config: StaffConfig,
  code: string,
  nonce: string,
  verifier: string,
  currentTime: () => Date
) => {
  const result = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
      redirect_uri: REDIRECT_URI,
      client_id: config.clientId,
      client_secret: Redacted.value(config.clientSecret),
    }),
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!result.ok) {
    return;
  }
  const { id_token } = TokenResponse(await result.json());
  return verifiedGoogleSubject(config, id_token, nonce, currentTime());
};
