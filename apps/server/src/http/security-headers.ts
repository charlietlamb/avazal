type Fetch = (request: Request) => Promise<Response>;

const SECURITY_HEADERS: ReadonlyArray<readonly [string, string]> = [
  ["strict-transport-security", "max-age=63072000"],
  ["x-content-type-options", "nosniff"],
  ["referrer-policy", "no-referrer"],
];

export const withSecurityHeaders =
  (fetch: Fetch): Fetch =>
  async (request) => {
    const response = await fetch(request);
    const missing = SECURITY_HEADERS.filter(
      ([name]) => !response.headers.has(name)
    );
    if (missing.length === 0) {
      return response;
    }
    const headers = new Headers(response.headers);
    for (const [name, value] of missing) {
      headers.set(name, value);
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  };
