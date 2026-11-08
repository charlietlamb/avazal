import { Data } from "effect";
export type Params = Readonly<Record<string, unknown>>;

export class SlackError extends Data.TaggedError("SlackError")<{
  readonly code: string;
}> {}

const SECRET_PARAMS = new Set([
  "token",
  "client_secret",
  "code",
  "code_verifier",
]);

export const textParam = (params: Params, key: string) => {
  const value = params[key];
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return;
};

export const requiredParam = (params: Params, key: string) => {
  const value = textParam(params, key);
  if (value === undefined || value === "") {
    throw new SlackError({ code: "invalid_arguments" });
  }
  return value;
};

export const flagParam = (params: Params, key: string) => {
  const value = textParam(params, key);
  return value === "true" || value === "1";
};

export const listParam = (params: Params, key: string, fallback: string) =>
  (textParam(params, key) ?? fallback)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

export const jsonParam = (params: Params, key: string): unknown => {
  const value = params[key];
  if (typeof value !== "string") {
    return value;
  }
  try {
    return JSON.parse(value);
  } catch {
    throw new SlackError({ code: "invalid_blocks" });
  }
};

export const isRecord = (value: unknown): value is Params =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const jsonObjectOf = (body: string): unknown => {
  try {
    return JSON.parse(body);
  } catch {
    throw new SlackError({ code: "invalid_json" });
  }
};

const bodyParams = async (request: Request): Promise<Params> => {
  const contentType = request.headers.get("content-type") ?? "";
  const body = await request.text();
  if (body === "") {
    return {};
  }
  if (contentType.includes("application/json")) {
    const parsed = jsonObjectOf(body);
    return isRecord(parsed) ? parsed : {};
  }
  return Object.fromEntries(new URLSearchParams(body));
};

export const readParams = async (
  request: Request,
  url: URL
): Promise<Params> => ({
  ...Object.fromEntries(url.searchParams),
  ...(request.method === "POST" ? await bodyParams(request) : {}),
});

export const bearerOf = (request: Request, params: Params) => {
  const header = request.headers.get("authorization") ?? "";
  return header.startsWith("Bearer ")
    ? header.slice("Bearer ".length)
    : textParam(params, "token");
};

export const loggable = (params: Params): Params =>
  Object.fromEntries(
    Object.entries(params).filter(([key]) => !SECRET_PARAMS.has(key))
  );

const encodeCursor = (key: string) =>
  Buffer.from(`next:${key}`).toString("base64");

const decodeCursor = (cursor: string) => {
  const decoded = Buffer.from(cursor, "base64").toString();
  if (!decoded.startsWith("next:")) {
    throw new SlackError({ code: "invalid_cursor" });
  }
  return decoded.slice("next:".length);
};

export const pageOf = <A>(
  items: readonly A[],
  keyOf: (item: A) => string,
  params: Params,
  defaultLimit: number
) => {
  const cursor = textParam(params, "cursor");
  const start =
    cursor === undefined || cursor === ""
      ? 0
      : items.findIndex((item) => keyOf(item) === decodeCursor(cursor));
  if (start < 0) {
    throw new SlackError({ code: "invalid_cursor" });
  }
  const limit = Number(textParam(params, "limit") ?? defaultLimit);
  const end = limit > 0 ? start + limit : items.length;
  const next = items[end];
  return {
    items: items.slice(start, end),
    hasMore: next !== undefined,
    response_metadata: {
      next_cursor: next === undefined ? "" : encodeCursor(keyOf(next)),
    },
  };
};
