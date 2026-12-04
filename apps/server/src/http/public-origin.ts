import {
  type PublicOrigins,
  resourceOriginsOf,
} from "@avazal/auth/oauth/resource-config";

export const makePublicOrigin = (origins: PublicOrigins, web: string) => {
  const allowed = resourceOriginsOf(origins, web);
  return (request: Request) => {
    const url = new URL(request.url);
    const host = request.headers.get("x-forwarded-host") ?? url.host;
    return (
      allowed.find((origin) => new URL(origin).host === host) ?? origins.api
    );
  };
};
