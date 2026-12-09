import type { AuthInstance } from "@avazal/auth";
import {
  ErrorResponseSchema,
  HealthResponseSchema,
} from "@avazal/schema/api/api";
import {
  API_PATH,
  DASHBOARD_API_PATH,
  ICON_URL,
  MCP_PATH,
} from "@avazal/schema/public/endpoints";
import { AUTH_BASE_PATH, DISCOVERY_PATHS } from "@avazal/schema/public/oauth";
import { withBoundedBody } from "../http/bounded-body";
import { withOpenCors } from "../http/cors";
import { json } from "../http/json";
import type { ApiHandler } from "./api";
import type { Discovery } from "./auth/discovery";
import { type ErrorUrlOf, handleAuth } from "./auth/handler";

const AUTH_BODY = { bytes: 64 * 1024, millis: 10_000 };

const isAuthPath = (pathname: string) =>
  pathname === AUTH_BASE_PATH || pathname.startsWith(`${AUTH_BASE_PATH}/`);

const OAUTH_CLIENT_PATHS = ["register", "token", "revoke"].map(
  (endpoint) => `${AUTH_BASE_PATH}/oauth2/${endpoint}`
);

const isApiPath = (pathname: string) =>
  pathname === MCP_PATH ||
  pathname.startsWith(`${API_PATH}/`) ||
  pathname.startsWith(`${DASHBOARD_API_PATH}/`) ||
  pathname.startsWith("/webhooks/");

export type DevRoute = (request: Request) => Promise<Response>;

export type DevRoutes = Readonly<Record<string, DevRoute>>;

export const route = (
  request: Request,
  auth: AuthInstance,
  discovery: Discovery,
  api: ApiHandler,
  devRoutes: DevRoutes,
  deepHealth: () => Promise<Response>,
  consentErrorUrlOf: ErrorUrlOf
) => {
  const { pathname } = new URL(request.url);
  const devRoute = devRoutes[`${request.method} ${pathname}`];

  if (devRoute) {
    return devRoute(request);
  }

  if (pathname === "/healthz" || pathname === "/v1/health") {
    return json(HealthResponseSchema, { ok: true });
  }

  if (pathname === "/favicon.ico") {
    return Response.redirect(ICON_URL, 308);
  }

  if (pathname === "/healthz/deep") {
    return deepHealth();
  }

  if (DISCOVERY_PATHS.includes(pathname)) {
    return withOpenCors(request, discovery);
  }

  if (OAUTH_CLIENT_PATHS.includes(pathname)) {
    return withOpenCors(request, (open) =>
      withBoundedBody(open, AUTH_BODY, (bounded) => auth.handler(bounded))
    );
  }

  if (isAuthPath(pathname)) {
    return withBoundedBody(request, AUTH_BODY, (bounded) =>
      handleAuth(bounded, auth, consentErrorUrlOf)
    );
  }

  if (isApiPath(pathname)) {
    return api(request);
  }

  return json(ErrorResponseSchema, { error: "Not found" }, { status: 404 });
};
