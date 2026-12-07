const refused = (status: number, error: string) =>
  Response.json({ error }, { status, headers: { connection: "close" } });

const readWithin = async (
  reader: ReadableStreamDefaultReader<Uint8Array>,
  limit: number
) => {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      return Buffer.concat(chunks);
    }
    size += value.byteLength;
    if (size > limit) {
      return null;
    }
    chunks.push(value);
  }
};

const within = <A>(work: Promise<A>, millis: number) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<"late">((resolve) => {
    timer = setTimeout(() => resolve("late"), millis);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
};

export const withBoundedBody = async (
  request: Request,
  limits: { readonly bytes: number; readonly millis: number },
  handle: (request: Request) => Promise<Response>
) => {
  if (request.body === null) {
    return handle(request);
  }
  if (Number(request.headers.get("content-length")) > limits.bytes) {
    return refused(413, "Request body too large");
  }
  const reader = request.body.getReader();
  const body = await within(readWithin(reader, limits.bytes), limits.millis);
  if (body === "late" || body === null) {
    reader.cancel().catch(() => undefined);
    return body === "late"
      ? refused(408, "Request body too slow")
      : refused(413, "Request body too large");
  }
  return handle(
    new Request(request.url, {
      method: request.method,
      headers: request.headers,
      body,
      signal: request.signal,
    })
  );
};
