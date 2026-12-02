import { AvazalApi } from "@avazal/schema/api/avazal-api";
import {
  API_REFERENCE_PATH,
  MCP_PATH,
  OPENAPI_PATH,
} from "@avazal/schema/public/endpoints";
import { AUTH_BASE_PATH, DISCOVERY_PATHS } from "@avazal/schema/public/oauth";
import { PublicApi } from "@avazal/schema/public/public-api";
import { make, type PathInput } from "find-my-way-ts";

const PARAMETER = /:[\w]+/g;
const router = make<string>();
const methods = new Set(["HEAD"]);

const add = (method: string, path: PathInput) => {
  methods.add(method);
  router.on(method, path, `${method} ${path.replaceAll(PARAMETER, ":id")}`);
};

for (const api of [AvazalApi, PublicApi]) {
  for (const group of Object.values(api.groups)) {
    for (const { method, path } of Object.values(group.endpoints)) {
      add(method, path);
    }
  }
}

for (const path of [
  "/healthz",
  "/healthz/deep",
  "/v1/health",
  API_REFERENCE_PATH,
  OPENAPI_PATH,
]) {
  add("GET", path as PathInput);
}
for (const method of ["GET", "POST", "DELETE", "OPTIONS"]) {
  add(method, MCP_PATH);
}
for (const method of ["GET", "OPTIONS"]) {
  for (const path of DISCOVERY_PATHS) {
    add(method, path as PathInput);
  }
}
for (const endpoint of ["register", "token", "revoke"]) {
  for (const method of ["POST", "OPTIONS"]) {
    add(method, `${AUTH_BASE_PATH}/oauth2/${endpoint}`);
  }
}
export const routeOf = (method: string, pathname: string) => {
  const matched = methods.has(method)
    ? router.find(method, pathname)?.handler
    : undefined;
  if (matched !== undefined) {
    return matched;
  }
  if (method === "HEAD") {
    const get = router.find("GET", pathname)?.handler;
    if (get?.startsWith("GET ")) {
      return `HEAD ${get.slice(4)}`;
    }
  }
  if (pathname === AUTH_BASE_PATH) {
    return AUTH_BASE_PATH;
  }
  return pathname.startsWith(`${AUTH_BASE_PATH}/`)
    ? `${AUTH_BASE_PATH}/*`
    : "other";
};
