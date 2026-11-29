const REVALIDATED =
  /^\/v1\/chat\/(?:sidebar|threads|activity|conversations\/[^/]+\/messages)$/;
const WEAK = /^W\//;

const opaque = (tag: string) => tag.trim().replace(WEAK, "");

const matches = (header: string | null, etag: string) =>
  header !== null &&
  (header.trim() === "*" ||
    header.split(",").some((tag) => opaque(tag) === opaque(etag)));

const revalidated = (request: Request, response: Response) =>
  request.method === "GET" &&
  response.status === 200 &&
  !response.headers.has("etag") &&
  REVALIDATED.test(new URL(request.url).pathname);

export const revalidate = async (request: Request, response: Response) => {
  if (!revalidated(request, response)) {
    return response;
  }
  const body = await response.bytes();
  const etag = `W/"${body.byteLength.toString(36)}-${Bun.hash(body).toString(36)}"`;
  const headers = new Headers(response.headers);
  headers.set("etag", etag);
  headers.set("cache-control", "private, no-cache");
  if (!matches(request.headers.get("if-none-match"), etag)) {
    return new Response(body, { status: 200, headers });
  }
  headers.delete("content-type");
  headers.delete("content-length");
  return new Response(null, { status: 304, headers });
};
