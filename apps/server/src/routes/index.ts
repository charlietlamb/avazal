import type { AuthInstance } from "@avazal/auth";
import {
  ErrorResponseSchema,
  HealthResponseSchema,
} from "@avazal/schema/api/api";
import { json } from "../http/json";
import type { ApiHandler } from "./api";
import { type ErrorUrlOf, handleAuth } from "./auth/handler";

const isAuthPath = (pathname: string) =>
  pathname === "/api/auth" || pathname.startsWith("/api/auth/");

const isApiPath = (pathname: string) =>
  pathname === "/mcp" ||
  pathname.startsWith("/v1/") ||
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
  const devRoute = devRoutes[pathname];

  if (devRoute && request.method === "POST") {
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
