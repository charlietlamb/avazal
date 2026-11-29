const MAX_ENTRIES = 64;

interface Entry {
  readonly body: ArrayBuffer;
  readonly etag: string;
  readonly headers: Headers;
}

export const makeRevalidationCache = (maxEntries = MAX_ENTRIES) => {
  const entries = new Map<string, Entry>();

  const remember = (key: string, entry: Entry) => {
    entries.delete(key);
    entries.set(key, entry);
    for (const oldest of entries.keys()) {
      if (entries.size <= maxEntries) {
        return;
      }
      entries.delete(oldest);
    }
  };

  const conditional = (key: string, headers: Headers) => {
    const entry = entries.get(key);
    if (entry !== undefined && !headers.has("if-none-match")) {
      headers.set("if-none-match", entry.etag);
    }
  };

  const settle = async (key: string, response: Response) => {
    const entry = entries.get(key);
    if (response.status === 304 && entry !== undefined) {
      remember(key, entry);
      return new Response(entry.body, { status: 200, headers: entry.headers });
    }
    const etag = response.headers.get("etag");
    if (response.status !== 200 || etag === null) {
      entries.delete(key);
      return response;
    }
    const body = await response.arrayBuffer();
    remember(key, { body, etag, headers: response.headers });
    return new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  };

  return { conditional, settle };
};
