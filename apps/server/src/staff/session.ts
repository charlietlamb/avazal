import { createHmac } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { STAFF_ORIGIN, type StaffConfig } from "./config";

const COOKIE_SEPARATOR = /;\s*/;
const SESSION = "__Host-avazal-staff";
const LIFETIME_SECONDS = 15 * 60;
const SIGNING = {
  issuer: STAFF_ORIGIN,
  audience: "avazal-staff",
  algorithms: ["HS256"],
};

export const cookieValue = (request: Request, name: string) =>
  request.headers
    .get("cookie")
    ?.split(COOKIE_SEPARATOR)
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1);

export const hostCookie = (name: string, value: string, maxAge: number) =>
  `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

export const newSession = async (
  config: StaffConfig,
  subject: string,
  now: Date
) => {
  const issued = Math.floor(now.getTime() / 1000);
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(SIGNING.issuer)
    .setAudience(SIGNING.audience)
    .setSubject(subject)
    .setIssuedAt(issued)
    .setExpirationTime(issued + LIFETIME_SECONDS)
    .sign(config.key);
  return hostCookie(SESSION, token, LIFETIME_SECONDS);
};

export const clearSession = () => hostCookie(SESSION, "", 0);

export const staffSubject = async (
  config: StaffConfig,
  request: Request,
  now: Date
) => {
  const token = cookieValue(request, SESSION);
  if (!token || token.length > 1024) {
    return;
  }
  const { payload } = await jwtVerify(token, config.key, {
    ...SIGNING,
    currentDate: now,
    requiredClaims: ["sub", "iat", "exp"],
    maxTokenAge: LIFETIME_SECONDS,
  }).catch(() => ({ payload: { sub: undefined } }));
  return payload.sub && config.allowed.has(payload.sub)
    ? payload.sub
    : undefined;
};

export const staffAuditId = (config: StaffConfig, subject: string) =>
  createHmac("sha256", config.key)
    .update(`staff-audit:${subject}`)
    .digest("hex");
