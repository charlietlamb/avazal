import type { Server } from "bun";
import { authorize } from "./consent";
import type { FakeState } from "./fake-state";
import { receiveUpload, serveFile } from "./files";
import { rateLimitedFor, takeFailure, throttleFor } from "./harness";
import type { FakeEvent } from "./messages";
import { authMethods } from "./methods/auth";
import { canvasMethods } from "./methods/canvases";
import { channelsMethods } from "./methods/channels";
import { chatMethods } from "./methods/chat";
import { conversationsMethods } from "./methods/conversations";
import { filesMethods } from "./methods/files";
import type { Caller, MethodContext, SlackMethod } from "./methods/method";
import { peopleMethods } from "./methods/people";
import { scheduledMethods } from "./methods/scheduled";
import { surfacesMethods } from "./methods/surfaces";
import { usersMethods } from "./methods/users";
import { writeMethods } from "./methods/writes";
import {
  bearerOf,
  loggable,
  type Params,
  readParams,
  SlackError,
  textParam,
} from "./params";
import type { SocketData } from "./socket";

type ControlRoutes = ReadonlyMap<string, (body: unknown) => Promise<unknown>>;

export interface RouteDeps {
  readonly controls: ControlRoutes;
  readonly emit: (emitted: FakeEvent, now: number) => void;
  readonly now: () => number;
  readonly server: Server<SocketData>;
  readonly state: FakeState;
}

const METHODS: ReadonlyMap<string, SlackMethod> = new Map(
  Object.entries({
    ...authMethods,
    ...canvasMethods,
    ...usersMethods,
    ...conversationsMethods,
    ...channelsMethods,
    ...peopleMethods,
    ...chatMethods,
    ...writeMethods,
    ...scheduledMethods,
    ...filesMethods,
    ...surfacesMethods,
  })
);

const slackError = (error: string) => Response.json({ ok: false, error });

const clampLimit = (params: Params, maxObjects: number): Params => {
  const asked = Number(textParam(params, "limit") ?? maxObjects);
  return {
    ...params,
    limit: String(
      Number.isFinite(asked) && asked > 0
        ? Math.min(asked, maxObjects)
        : maxObjects
    ),
  };
};

const callerOf = (state: FakeState, token: string | undefined): Caller => {
  const held =
    token === undefined ? undefined : state.workspace.tokens.get(token);
  if (token === undefined || held === undefined) {
    throw new SlackError("not_authed");
  }
  if (held.revoked) {
    throw new SlackError("token_revoked");
  }
  return held.appId === undefined
    ? { token, userId: held.userId }
    : { token, userId: held.userId, appId: held.appId };
};

const run = (method: SlackMethod, context: MethodContext, token?: string) => {
  try {
    const body =
      method.auth === "user"
        ? method.run(context, callerOf(context.state, token))
        : method.run(context);
    return Response.json({ ok: true, ...body });
  } catch (error) {
    if (error instanceof SlackError) {
      return slackError(error.code);
    }
    throw error;
  }
};

const callMethod = async (deps: RouteDeps, request: Request, url: URL) => {
  const { state } = deps;
  const name = url.pathname.slice("/api/".length);
  const now = deps.now();
  const params = await readParams(request, url);
  const token = bearerOf(request, params);
  const holder =
    token === undefined ? undefined : state.workspace.tokens.get(token);
  state.harness.requests.push({
    method: name,
    params: loggable(params),
    tokenUserId: holder?.userId,
    at: now,
  });
  if (state.harness.latencyMs > 0) {
    await Bun.sleep(state.harness.latencyMs);
  }
  const method = METHODS.get(name);
  if (method === undefined) {
    return slackError("unknown_method");
  }
  const failure = takeFailure(state.harness, name);
  if (failure !== undefined) {
    return Response.json(
      { ok: false, error: failure.error ?? "fatal_error" },
      { status: failure.status }
    );
  }
  const retryAfter = rateLimitedFor(state.harness, name, now);
  if (retryAfter !== undefined) {
    return Response.json(
      { ok: false, error: "ratelimited" },
      { status: 429, headers: { "Retry-After": String(retryAfter) } }
    );
  }
  const verdict = throttleFor(state.harness, name, now);
  if (verdict._tag === "Wait") {
    return Response.json(
      { ok: false, error: "ratelimited" },
      {
        status: 429,
        headers: { "Retry-After": String(verdict.retryAfterSeconds) },
      }
    );
  }
  const context: MethodContext = {
    state,
    params:
      verdict._tag === "Clamped"
        ? clampLimit(params, verdict.maxObjects)
        : params,
    now,
    request,
    url,
    emit: (emitted) => deps.emit(emitted, now),
  };
  return run(method, context, token);
};

const callControl = async (deps: RouteDeps, request: Request, url: URL) => {
  const control = deps.controls.get(url.pathname.slice("/control/".length));
  if (control === undefined || request.method !== "POST") {
    return Response.json({ error: "unknown_control" }, { status: 404 });
  }
  const text = await request.text();
  const body: unknown = text === "" ? {} : JSON.parse(text);
  return Response.json((await control(body)) ?? { ok: true });
};

const upgradeSocket = (deps: RouteDeps, request: Request, url: URL) => {
  const ticket = url.searchParams.get("ticket") ?? "";
  if (!deps.state.hub.tickets.delete(ticket)) {
    return new Response("invalid ticket", { status: 401 });
  }
  return deps.server.upgrade(request, { data: { ticket } })
    ? undefined
    : new Response("upgrade failed", { status: 400 });
};

export const handle = (
  deps: RouteDeps,
  request: Request
): Response | undefined | Promise<Response | undefined> => {
  const url = new URL(request.url);
  if (url.pathname.startsWith("/api/")) {
    return callMethod(deps, request, url);
  }
  if (url.pathname.startsWith("/control/")) {
    return callControl(deps, request, url);
  }
  if (url.pathname.startsWith("/upload/")) {
    return receiveUpload(
      deps.state.workspace,
      url.pathname.slice("/upload/".length),
      request
    );
  }
  if (url.pathname.startsWith("/files-pri/")) {
    return serveFile(
      deps.state.workspace,
      url.pathname.slice("/files-pri/".length),
      request.headers.get("range")
    );
  }
  if (url.pathname === "/socket") {
    return upgradeSocket(deps, request, url);
  }
  if (url.pathname === "/oauth/v2/authorize") {
    return authorize(deps.state.consent, deps.state.config, url);
  }
  return new Response("not found", { status: 404 });
};
