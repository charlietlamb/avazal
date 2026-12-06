const LOOPBACK_SUFFIX = ".localhost";

export const post = (
  target: string,
  body: Uint8Array | string,
  headers: Record<string, string>
) => {
  const url = new URL(target);
  const host = url.host;
  if (url.hostname.endsWith(LOOPBACK_SUFFIX)) {
    url.hostname = "127.0.0.1";
  }
  return fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers, host },
    body: typeof body === "string" ? body : Buffer.from(body),
  });
};
