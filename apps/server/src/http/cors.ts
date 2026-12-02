const OPEN_CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers":
    "authorization, content-type, mcp-protocol-version",
  "access-control-expose-headers": "www-authenticate",
  "access-control-max-age": "86400",
};

export const withOpenCors = async (
  request: Request,
  handle: (request: Request) => Promise<Response>
) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: OPEN_CORS });
  }
  const response = await handle(request);
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(OPEN_CORS)) {
    headers.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};
