import { busyRetryAfterSeconds } from "@avazal/schema/chat/api/chat";
import { TRACE_ID_HEADER } from "@avazal/schema/errors";
import {
  MAX_DELAY_MS,
  requestedWaitMs,
  spreadWaitMs,
} from "@avazal/schema/http/backoff";
import { Data, Option, Schema } from "effect";
import { fetchRead } from "@/lib/desktop/desktop-read";
import {
  connectivity,
  isReachFailure,
  isUnreachableStatus,
} from "@/lib/network/connectivity";

export class ApiError extends Data.TaggedError("ApiError")<{
  readonly body: unknown;
  readonly message: string;
  readonly path: string;
  readonly status: number;
  readonly traceId: string | null;
}> {
  constructor(
    path: string,
    status: number,
    body: unknown = null,
    traceId: string | null = null
  ) {
    super({ body, message: `${path} ${status}`, path, status, traceId });
  }
}

export const hasStatus = (error: unknown, status: number) =>
  error instanceof ApiError && error.status === status;

export const isNotFound = (error: unknown) => hasStatus(error, 404);

const errorBody = (response: Response): Promise<unknown> =>
  response.json().catch(() => null);

const READ_TIMEOUT_MS = 30_000;
const BUSY_RETRIES = 2;
const TOO_MANY_REQUESTS = 429;
const REJECTED = 422;

const isRead = (init?: RequestInit) =>
  (init?.method ?? "GET").toUpperCase() === "GET";

const withReadTimeout = (init?: RequestInit): RequestInit => ({
  ...init,
  cache: init?.cache ?? "no-cache",
  signal: AbortSignal.any([
    ...(init?.signal ? [init.signal] : []),
    AbortSignal.timeout(READ_TIMEOUT_MS),
  ]),
});

const send = (path: string, init?: RequestInit) =>
  isRead(init) ? fetchRead(path, withReadTimeout(init)) : fetch(path, init);

const cooldowns = new Map<
  string,
  { readonly response: Response; readonly until: number }
>();

const busyForMs = async (response: Response) => {
  if (response.status === TOO_MANY_REQUESTS) {
    return requestedWaitMs(response);
  }
  if (response.status !== REJECTED) {
    return null;
  }
  const seconds = busyRetryAfterSeconds(await errorBody(response.clone()));
  return Option.isSome(seconds) ? seconds.value * 1000 : null;
};

const holdIfBusy = async (path: string, response: Response) => {
  const wait = await busyForMs(response);
  if (wait === null) {
    cooldowns.delete(path);
    return;
  }
  cooldowns.set(path, {
    response: response.clone(),
    until: Date.now() + wait,
  });
};

const cooling = (path: string, init?: RequestInit) => {
  const held = isRead(init) ? cooldowns.get(path) : undefined;
  return held !== undefined && held.until > Date.now()
    ? held.response.clone()
    : null;
};

const sendPatiently = async (
  path: string,
  init?: RequestInit,
  retries = BUSY_RETRIES
): Promise<Response> => {
  const response = await send(path, init);
  if (isRead(init)) {
    await holdIfBusy(path, response);
  }
  const wait = requestedWaitMs(response);
  if (retries === 0 || wait === null || wait > MAX_DELAY_MS) {
    return response;
  }
  await new Promise((done) => setTimeout(done, spreadWaitMs(wait)));
  init?.signal?.throwIfAborted();
  return sendPatiently(path, init, retries - 1);
};

const sendUnlessCooling = (path: string, init?: RequestInit) => {
  const held = cooling(path, init);
  return held === null ? sendPatiently(path, init) : Promise.resolve(held);
};

const observed = (path: string, init?: RequestInit) =>
  sendUnlessCooling(path, init).then(
    (response) => {
      if (isUnreachableStatus(response.status)) {
        connectivity.failed();
      } else {
        connectivity.reached();
      }
      return response;
    },
    (error: unknown) => {
      if (!init?.signal?.aborted && isReachFailure(error)) {
        connectivity.failed();
      }
      throw error;
    }
  );

const shouldResend = (outcome: Response | unknown, init?: RequestInit) =>
  outcome instanceof Response
    ? isUnreachableStatus(outcome.status)
    : !init?.signal?.aborted && outcome instanceof TypeError;

const whenReachable = (path: string, init?: RequestInit) =>
  connectivity.status() === "online"
    ? observed(path, init)
    : connectivity.ready(init?.signal).then(() => observed(path, init));

const sendRead = async (path: string, init?: RequestInit) => {
  const first = await whenReachable(path, init).catch(
    (error: unknown) => error
  );
  if (!shouldResend(first, init)) {
    if (first instanceof Response) {
      return first;
    }
    throw first;
  }
  return whenReachable(path, init);
};

export const request = async (path: string, init?: RequestInit) => {
  const response = await (isRead(init)
    ? sendRead(path, init)
    : observed(path, init));
  if (!response.ok) {
    throw new ApiError(
      path,
      response.status,
      await errorBody(response),
      response.headers.get(TRACE_ID_HEADER)
    );
  }
  return response;
};

export const requestJson = async <A, I>(
  schema: Schema.Schema<A, I>,
  path: string,
  init?: RequestInit
): Promise<A> =>
  Schema.decodeUnknownSync(schema)(await (await request(path, init)).json());

export const jsonBody = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

const tagOf = (body: unknown) =>
  typeof body === "object" &&
  body !== null &&
  "_tag" in body &&
  typeof body._tag === "string"
    ? body._tag
    : undefined;

export const apiErrorTag = (error: unknown) =>
  error instanceof ApiError ? tagOf(error.body) : undefined;

export const apiErrorBody = <A, I>(schema: Schema.Schema<A, I>) => {
  const decode = Schema.decodeUnknownOption(schema);
  return (error: unknown): A | null =>
    error instanceof ApiError ? Option.getOrNull(decode(error.body)) : null;
};
