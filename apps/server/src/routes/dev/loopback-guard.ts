import type { DevRoute } from "../index";

const LOOPBACK_HOSTNAMES: ReadonlySet<string> = new Set([
  "localhost",
  "127.0.0.1",
  "[::1]",
]);

const LOOPBACK_ADDRESSES: ReadonlySet<string> = new Set([
  "127.0.0.1",
  "::1",
  "::ffff:127.0.0.1",
]);

const CLIENT_ADDRESS_HEADERS: readonly string[] = [
  "x-forwarded-for",
  "x-real-ip",
  "cf-connecting-ip",
];

const NOT_LOOPBACK = "Dev routes only answer requests made on this machine.";

const listHeader = (headers: Headers, name: string): readonly string[] => {
  const value = headers.get(name);
  return value === null ? [] : value.split(",").map((entry) => entry.trim());
};

const isLoopbackHostname = (hostname: string): boolean =>
  LOOPBACK_HOSTNAMES.has(hostname) || hostname.endsWith(".localhost");

const isLoopbackUrl = (url: string): boolean =>
  URL.canParse(url) && isLoopbackHostname(new URL(url).hostname);

const isLoopbackAuthority = (authority: string): boolean =>
  authority.length > 0 && isLoopbackUrl(`http://${authority}`);

const isLoopbackOrigin = (origin: string | null): boolean =>
  origin === null || isLoopbackUrl(origin);

export const isLoopbackRequest = (request: Request): boolean => {
  const { headers } = request;
  const hosts = [...listHeader(headers, "host"), new URL(request.url).host];
  const forwardedHosts = listHeader(headers, "x-forwarded-host");
  const clientAddresses = CLIENT_ADDRESS_HEADERS.flatMap((name) =>
    listHeader(headers, name)
  );
  return (
    [...hosts, ...forwardedHosts].every(isLoopbackAuthority) &&
    isLoopbackOrigin(headers.get("origin")) &&
    clientAddresses.every((address) => LOOPBACK_ADDRESSES.has(address))
  );
};

export const onlyFromLoopback =
  (handler: DevRoute): DevRoute =>
  (request) =>
    isLoopbackRequest(request)
      ? handler(request)
      : Promise.resolve(
          Response.json({ error: NOT_LOOPBACK }, { status: 403 })
        );
