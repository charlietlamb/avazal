import type { AuthInstance } from "@avazal/auth";
import {
  ErrorResponseSchema,
  HealthResponseSchema,
} from "@avazal/schema/api/api";
import { API_PATH, MCP_PATH } from "@avazal/schema/public/endpoints";
import { json } from "../http/json";
import type { ApiHandler } from "./api";
import { type ErrorUrlOf, handleAuth } from "./auth/handler";

const isAuthPath = (pathname: string) =>
  pathname === "/api/auth" || pathname.startsWith("/api/auth/");

const isApiPath = (pathname: string) =>
  pathname === MCP_PATH ||
  pathname.startsWith(`${API_PATH}/`) ||
  pathname.startsWith("/webhooks/");

export type DevRoute = (request: Request) => Promise<Response>;

export type DevRoutes = Readonly<Record<string, DevRoute>>;

export const route = (
  request: Request,
  auth: AuthInstance,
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

  if (pathname === "/healthz/deep") {
    return deepHealth();
  }

  if (isAuthPath(pathname)) {
    return handleAuth(request, auth, consentErrorUrlOf);
  }

  if (isApiPath(pathname)) {
    return api(request);
  }

  return json(ErrorResponseSchema, { error: "Not found" }, { status: 404 });
};
