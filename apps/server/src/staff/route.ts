import { randomBytes } from "node:crypto";
import { dashboard } from "@avazal/admin/dashboard";
import { adminStylesheet } from "@avazal/admin/stylesheet";
import type { StaffMetrics } from "@avazal/schema/staff/metrics";
import type { Fetch } from "../http/server-busy";
import { type StaffAuth, staffAccess } from "./access";
import { acceptSession, appSignIn } from "./app-sign-in";
import {
  APP_ORIGIN,
  APP_SIGN_IN,
  SESSION_HANDOFF,
  STAFF_HOST,
  STAFF_ORIGIN,
  type StaffConfig,
} from "./config";
import { decodeCursor } from "./opaque-id";
import { redirect, staffHtml, staffResponse } from "./response";

const SIGN_OUT = "/staff/sign-out";
const STYLE = "/staff/style.css";
const APP_SIGN_IN_PATH = new URL(APP_SIGN_IN).pathname;

export interface StaffServices {
  readonly api: StaffAuth;
  readonly audit: (
    action: "sign-out" | "read",
    allowed: boolean
  ) => Promise<void>;
  readonly config: StaffConfig;
  readonly now: () => Date;
  readonly read: (
    now: Date,
    after?: number
  ) => Promise<StaffMetrics | undefined>;
}

const signOut = async (api: StaffAuth, request: Request) => {
  if (request.headers.get("origin") !== STAFF_ORIGIN) {
    return staffResponse(403);
  }
  const result = await api.signOut(request.headers);
  return result.ok ? redirect(APP_SIGN_IN, result) : staffResponse(503);
};

const handleStaff = async (
  { api, config, audit, now: currentTime, read }: StaffServices,
  request: Request,
  { pathname, searchParams }: URL
) => {
  const { method } = request;
  if (method === "POST" && pathname === SESSION_HANDOFF) {
    return acceptSession(api, request);
  }

  const action = pathname === SIGN_OUT ? "sign-out" : "read";
  const access = await staffAccess(api, request.headers);
  if (pathname !== STYLE || access !== "allowed") {
    await audit(action, access === "allowed");
  }
  if (access === "signed-out") {
    return redirect(APP_SIGN_IN);
  }
  if (access === "forbidden") {
    return staffResponse(403, "A verified avazal.com email is required.");
  }

  if (method === "GET" && pathname === STYLE) {
    const stylesheet = adminStylesheet();
    if (!(await stylesheet.exists())) {
      return staffResponse(503);
    }
    return staffResponse(200, stylesheet, {
      "content-type": "text/css; charset=utf-8",
    });
  }
  if (method === "POST" && pathname === SIGN_OUT) {
    return signOut(api, request);
  }
  if (method !== "GET" || pathname !== "/") {
    return staffResponse(404);
  }
  const now = currentTime();
  const page = searchParams.get("page");
  const after =
    page === null ? undefined : await decodeCursor(config, page, now);
  if (page !== null && after === undefined) {
    return redirect("/");
  }
  const metrics = await read(now, after);
  const nonce = randomBytes(18).toString("base64");
  const { status, html } = dashboard(
    metrics,
    page,
    searchParams.get("org"),
    nonce
  );
  return staffHtml(status, html, `'self' ${APP_ORIGIN}`, nonce);
};

export const withStaff =
  (services: StaffServices | undefined, fallback: Fetch): Fetch =>
  (request) => {
    const url = new URL(request.url);
    const host = request.headers.get("host")?.toLowerCase();
    if (url.hostname === STAFF_HOST || host === STAFF_HOST) {
      if (
        url.host !== STAFF_HOST ||
        (host !== undefined && host !== STAFF_HOST)
      ) {
        return Promise.resolve(staffResponse(404));
      }
      return services
        ? handleStaff(services, request, url).catch(() => staffResponse(503))
        : Promise.resolve(staffResponse(503));
    }
    if (url.pathname === APP_SIGN_IN_PATH) {
      return services
        ? appSignIn(services.api, request).catch(() => staffResponse(503))
        : Promise.resolve(staffResponse(503));
    }
    if (url.pathname === "/staff" || url.pathname.startsWith("/staff/")) {
      return Promise.resolve(staffResponse(404));
    }
    return fallback(request);
  };
