import { randomBytes } from "node:crypto";
import { escapeHtml } from "@avazal/schema/mail/content/html-escape";
import { withBoundedBody } from "../http/bounded-body";
import { type StaffAuth, staffAccess } from "./access";
import { APP_ORIGIN, SESSION_HANDOFF, STAFF_ORIGIN } from "./config";
import { redirect, staffHtml, staffResponse } from "./response";

const GOOGLE_ORIGIN = "https://accounts.google.com";
const tokenPattern = /^[a-zA-Z0-9_-]{32}$/;

const signInForm = `<!doctype html><html lang="en"><meta charset="utf-8">
<title>Sign in · Avazal</title><h1>Sign in to Avazal</h1>
<form method="post"><button>Sign in with Google</button></form></html>`;

const startGoogle = async (api: StaffAuth, headers: Headers) => {
  const result = await api.start(headers);
  const url = URL.parse(result.headers.get("location") ?? "");
  if (!result.ok || url?.origin !== GOOGLE_ORIGIN) {
    return staffResponse(503);
  }
  const nonce = randomBytes(18).toString("base64");
  const response = staffHtml(
    200,
    `<!doctype html><html lang="en"><meta charset="utf-8">
<title>Sign in · Avazal</title>
<a href="${escapeHtml(url.href)}">Sign in with Google</a>
<script nonce="${nonce}">location.replace(document.links[0].href)</script></html>`,
    "'none'",
    nonce
  );
  for (const cookie of result.headers.getSetCookie()) {
    response.headers.append("set-cookie", cookie);
  }
  return response;
};

export const appSignIn = async (api: StaffAuth, request: Request) => {
  if (request.method === "POST") {
    if (request.headers.get("origin") !== APP_ORIGIN) {
      return staffResponse(403);
    }
    return startGoogle(api, request.headers);
  }
  if (request.method !== "GET") {
    return staffResponse(404);
  }
  const access = await staffAccess(api, request.headers);
  if (access === "forbidden") {
    return staffResponse(403, "A verified avazal.com email is required.");
  }
  if (access === "signed-out") {
    return staffHtml(200, signInForm);
  }

  const { token } = await api.issue(request.headers);
  if (!tokenPattern.test(token)) {
    return staffResponse(503);
  }
  const nonce = randomBytes(18).toString("base64");
  return staffHtml(
    200,
    `<!doctype html><html lang="en"><meta charset="utf-8">
<title>Continue to Avazal Staff</title>
<form method="post" action="${STAFF_ORIGIN}${SESSION_HANDOFF}">
<input type="hidden" name="token" value="${token}"><button>Continue to Avazal Staff</button></form>
<script nonce="${nonce}">document.forms[0].submit()</script></html>`,
    STAFF_ORIGIN,
    nonce
  );
};

export const acceptSession = (api: StaffAuth, request: Request) => {
  if (request.headers.get("origin") !== APP_ORIGIN) {
    return Promise.resolve(staffResponse(403));
  }
  return withBoundedBody(
    request,
    { bytes: 128, millis: 3000 },
    async (bounded) => {
      const token = new URLSearchParams(await bounded.text()).get("token");
      if (token === null || !tokenPattern.test(token)) {
        return staffResponse(400);
      }
      const result = await api.accept(token);
      return result.ok ? redirect("/", result) : staffResponse(403);
    }
  );
};
