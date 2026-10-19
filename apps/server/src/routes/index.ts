import type { AuthInstance } from "@avazal/auth";
import type { ApiHandler } from "./api";
import { handleAuth } from "./auth/handler";
import { handleHealth } from "./health/handler";
import { handleNotFound } from "./not-found/handler";

const isAuthPath = (pathname: string) =>
  pathname === "/api/auth" || pathname.startsWith("/api/auth/");

const isApiPath = (pathname: string) =>
  pathname.startsWith("/v1/mail/") || pathname.startsWith("/webhooks/");

export const route = (
  request: Request,
  auth: AuthInstance,
  api: ApiHandler
) => {
  const { pathname } = new URL(request.url);

  if (pathname === "/healthz" || pathname === "/v1/health") {
    return handleHealth();
  }

  if (isAuthPath(pathname)) {
    return handleAuth(request, auth);
  }

  if (isApiPath(pathname)) {
    return api(request);
  }

  return handleNotFound();
};
