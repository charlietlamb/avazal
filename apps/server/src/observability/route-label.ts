import { AvazalApi } from "@avazal/schema/api/avazal-api";
import {
  API_REFERENCE_PATH,
  DASHBOARD_API_PATH,
  MCP_PATH,
  OPENAPI_PATH,
} from "@avazal/schema/public/endpoints";
import { AUTH_BASE_PATH, DISCOVERY_PATHS } from "@avazal/schema/public/oauth";
import { PublicApi } from "@avazal/schema/public/public-api";
import { make } from "find-my-way-ts";

const PARAMETER = /:[\w]+/g;
const methods = new Set(["HEAD", "OPTIONS"]);
const dashboard = make<string>();
const exact = new Map<string, string>();

const addExact = (path: string, allowed: Iterable<string>) => {
  for (const method of allowed) {
    const label = `${method} ${path}`;
    exact.set(label, label);
  }
};

for (const group of Object.values(AvazalApi.groups)) {
  for (const { method, path } of Object.values(group.endpoints)) {
    methods.add(method);
    dashboard.on(
      method,
      path,
      `${method} ${path.replaceAll(PARAMETER, ":id")}`
    );
  }
}

for (const group of Object.values(PublicApi.groups)) {
  for (const { method, path } of Object.values(group.endpoints)) {
    addExact(path, [method]);
  }
}

for (const path of [
  "/healthz",
  "/healthz/deep",
  "/v1/health",
  ...DISCOVERY_PATHS,
]) {
  addExact(path, methods);
}
for (const path of [API_REFERENCE_PATH, OPENAPI_PATH]) {
  addExact(path, ["GET", "HEAD"]);
}
addExact(MCP_PATH, methods);
addExact(`${AUTH_BASE_PATH}/get-session`, ["GET", "POST"]);
addExact(`${AUTH_BASE_PATH}/sign-out`, ["POST"]);
for (const endpoint of ["register", "token", "revoke"]) {
  addExact(`${AUTH_BASE_PATH}/oauth2/${endpoint}`, ["POST", "OPTIONS"]);
}

export const routeOf = (method: string, pathname: string) => {
  if (!methods.has(method)) {
    return "other";
  }
  const exactLabel = exact.get(`${method} ${pathname}`);
  if (exactLabel !== undefined) {
    return exactLabel;
  }
  if (
    pathname.startsWith(`${DASHBOARD_API_PATH}/`) ||
    pathname.startsWith("/webhooks/")
  ) {
    const matched = dashboard.find(method, pathname)?.handler;
    if (matched !== undefined) {
      return matched;
    }
    if (method === "HEAD") {
      const get = dashboard.find("GET", pathname)?.handler;
      if (get !== undefined) {
        return `HEAD ${get.slice(4)}`;
      }
    }
  }
  if (pathname === AUTH_BASE_PATH) {
    return AUTH_BASE_PATH;
  }
  return pathname.startsWith(`${AUTH_BASE_PATH}/`)
    ? `${AUTH_BASE_PATH}/*`
    : "other";
};
