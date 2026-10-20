import { type AuthInstance, consentErrorUrl } from "@avazal/auth";
import type { ApiHandler } from "./api";
import { handleAuth } from "./auth/handler";
import { handleHealth } from "./health/handler";
import { handleNotFound } from "./not-found/handler";

const isAuthPath = (pathname: string) =>
  pathname === "/api/auth" || pathname.startsWith("/api/auth/");

const isApiPath = (pathname: string) =>
  pathname === "/v1/billing" ||
  pathname.startsWith("/v1/mail/") ||
  pathname.startsWith("/v1/org/") ||
  pathname.startsWith("/webhooks/");

export type DevRoutes = Readonly<
  Record<string, (request: Request) => Promise<Response>>
>;

export const route = (
  request: Request,
  auth: AuthInstance,
  api: ApiHandler,
  devRoutes: DevRoutes
) => {
  const { pathname } = new URL(request.url);
  const devRoute = devRoutes[pathname];

  if (devRoute && request.method === "POST") {
    return devRoute(request);
  }

  if (pathname === "/healthz" || pathname === "/v1/health") {
    return handleHealth();
  }

  if (isAuthPath(pathname)) {
    return handleAuth(request, auth, (state) => consentErrorUrl(auth, state));
  }

  if (isApiPath(pathname)) {
    return api(request);
  }

  return handleNotFound();
};
