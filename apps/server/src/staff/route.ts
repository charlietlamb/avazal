import type { Fetch } from "../http/server-busy";
import { CALLBACK, STAFF_HOST, STAFF_ORIGIN, type StaffConfig } from "./config";
import { dashboard, signIn, unavailable } from "./dashboard";
import { dashboardCss } from "./dashboard-css";
import {
  clearFlow,
  finishGoogleSignIn,
  GOOGLE_ISSUER,
  startGoogleSignIn,
} from "./google";
import type { StaffMetrics } from "./metrics-schema";
import { decodeCursor } from "./opaque-id";
import { clearSession, newSession, staffSubject } from "./session";

const SIGN_IN = "/staff/sign-in";
const SIGN_OUT = "/staff/sign-out";
const STYLE = "/staff/style.css";
const headers = {
  "cache-control": "no-store",
  "cross-origin-resource-policy": "same-origin",
  "x-content-type-options": "nosniff",
  "x-robots-tag": "noindex, nofollow",
};

const response = (
  status: number,
  body: string | null = null,
  extra: HeadersInit = {},
  googleForm = false
) => {
  const result = new Headers(extra);
  for (const [key, value] of Object.entries(headers)) {
    result.set(key, value);
  }
  if (!result.has("referrer-policy")) {
    result.set("referrer-policy", "no-referrer");
  }
  result.set(
    "content-security-policy",
    `default-src 'none'; style-src 'self'; form-action 'self'${googleForm ? ` ${GOOGLE_ISSUER}` : ""}; base-uri 'none'; frame-ancestors 'none'`
  );
  return new Response(body, { status, headers: result });
};

const html = (status: number, body: string, googleForm = false) =>
  response(
    status,
    body,
    {
      "content-type": "text/html; charset=utf-8",
      "referrer-policy": "same-origin",
    },
    googleForm
  );

const redirect = (location: string, ...cookies: string[]) =>
  response(303, null, [
    ["location", location],
    ...cookies.map((cookie): [string, string] => ["set-cookie", cookie]),
  ]);

export interface StaffServices {
  readonly audit: (
    action: "sign-in" | "sign-out" | "read",
    allowed: boolean,
    subject?: string
  ) => Promise<void>;
  readonly config: StaffConfig;
  readonly now: () => Date;
  readonly read: (
    now: Date,
    after?: string
  ) => Promise<StaffMetrics | undefined>;
}

const finishSignIn = async (
  {
    config,
    audit,
    now: currentTime,
  }: Pick<StaffServices, "config" | "audit" | "now">,
  request: Request
) => {
  const flow = await finishGoogleSignIn(config, request, currentTime);
  const subject = flow?.subject;
  await audit("sign-in", subject !== undefined, subject);
  if (subject) {
    return redirect(
      "/",
      clearFlow(),
      await newSession(config, subject, currentTime())
    );
  }
  return flow ? redirect("/?denied", clearFlow()) : redirect("/?denied");
};

const handleStaff = async (
  { config, audit, now: currentTime, read }: StaffServices,
  request: Request,
  url: URL
) => {
  const { pathname } = url;
  const { method } = request;
  if (method === "GET" && pathname === STYLE) {
    return response(200, dashboardCss, {
      "content-type": "text/css; charset=utf-8",
    });
  }
  if (method === "POST" && request.headers.get("origin") !== STAFF_ORIGIN) {
    return response(403);
  }

  if (method === "POST" && pathname === SIGN_IN) {
    const { location, cookie } = startGoogleSignIn(config);
    return redirect(location, cookie);
  }
  if (method === "GET" && pathname === CALLBACK) {
    return finishSignIn({ config, audit, now: currentTime }, request);
  }
  if (
    !(
      (method === "GET" && pathname === "/") ||
      (method === "POST" && pathname === SIGN_OUT)
    )
  ) {
    return response(404);
  }

  const now = currentTime();
  const subject = await staffSubject(config, request, now);
  if (method === "POST") {
    await audit("sign-out", subject !== undefined, subject);
    return redirect("/", clearSession(), clearFlow());
  }
  await audit("read", subject !== undefined, subject);
  if (!subject) {
    return html(200, signIn(url.searchParams.has("denied")), true);
  }

  const page = url.searchParams.get("page");
  const after =
    page === null ? undefined : await decodeCursor(config, page, now);
  if (page !== null && after === undefined) {
    return redirect("/");
  }
  const metrics = await read(now, after);
  return metrics
    ? html(200, dashboard(metrics, page !== null))
    : html(503, unavailable());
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
        return Promise.resolve(response(404));
      }
      return services
        ? handleStaff(services, request, url).catch(() => response(503))
        : Promise.resolve(response(503));
    }
    if (url.pathname === "/staff" || url.pathname.startsWith("/staff/")) {
      return Promise.resolve(response(404));
    }
    return fallback(request);
  };
