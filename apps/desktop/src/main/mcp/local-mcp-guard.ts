const LOOPBACK_HOSTS = ["127.0.0.1", "localhost"];
const FALLBACK_CLIENT = "mcp";

export interface LocalRequest {
  readonly fetchSite: string | undefined;
  readonly host: string | undefined;
  readonly origin: string | undefined;
}

export const admits = (request: LocalRequest, port: number) =>
  request.fetchSite === undefined &&
  request.origin === undefined &&
  LOOPBACK_HOSTS.some((host) => request.host === `${host}:${port}`);

export const clientOf = (userAgent: string | undefined) =>
  userAgent?.split("/")[0]?.trim().toLowerCase() || FALLBACK_CLIENT;
