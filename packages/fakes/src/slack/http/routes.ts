import type { Server } from "bun";
import { chaosPageLimit, methodFault, revokeDue } from "../chaos/chaos";
import { authorize } from "../consent";
import type { FakeState } from "../fake-state";
import { rateLimitedFor, takeFailure, throttleFor } from "../harness";
import {
  cdnDelay,
  cdnFault,
  expiredRequest,
  faultResponse,
  pacedOut,
  signInHtml,
  signInPage,
} from "../messages/cdn-faults";
import { receiveUpload, serveFile } from "../messages/files";
import type { FakeEvent } from "../messages/messages";
import { authMethods } from "../methods/auth";
import { canvasMethods } from "../methods/canvases";
import { channelsMethods } from "../methods/channels";
import { chatMethods } from "../methods/chat";
import { conversationsMethods } from "../methods/conversations";
import { filesMethods } from "../methods/files";
import type { Caller, MethodContext, SlackMethod } from "../methods/method";
import { openIdMethods } from "../methods/openid";
import { peopleMethods } from "../methods/people";
import { scheduledMethods } from "../methods/scheduled";
import { surfacesMethods } from "../methods/surfaces";
import { usersMethods } from "../methods/users";
import { viewsMethods } from "../methods/views";
import { writeMethods } from "../methods/writes";
import {
  OPENID_AUTHORIZE_PATH,
  OPENID_DISCOVERY_PATH,
  OPENID_KEYS_PATH,
  openIdDiscovery,
  openIdKeys,
} from "../openid";
import { revokeUser } from "../workspace/lifecycle";
import {
  bearerOf,
  loggable,
  type Params,
  readParams,
  SlackError,
  textParam,
} from "./params";
import type { SocketData } from "./socket";

export interface RouteDeps {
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
    ...viewsMethods,
    ...openIdMethods,
  })
);

const slackError = (error: string) => Response.json({ ok: false, error });

const rateLimited = (retryAfterSeconds: number) =>
  Response.json(
    { ok: false, error: "ratelimited" },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
  );

const revokeLiveUsers = ({ emit, state }: RouteDeps, now: number) => {
  const users = new Set(
    [...state.workspace.tokens.values()]
      .filter((token) => token.appId === undefined && !token.revoked)
      .map((token) => token.userId)
  );
  for (const userId of users) {
    emit(revokeUser(state.workspace, now, userId), now);
  }
};

const chaosResponse = async (deps: RouteDeps, name: string, now: number) => {
  const { chaos } = deps.state.harness;
  const fault = methodFault(chaos, name);
  if (fault.delayMs > 0) {
    await Bun.sleep(fault.delayMs);
  }
  if (revokeDue(chaos)) {
    revokeLiveUsers(deps, now);
  }
  switch (fault._tag) {
    case "None":
      return;
    case "RateLimited":
      return rateLimited(fault.retryAfterSeconds);
    case "Timeout":
      return new Response("upstream request timeout", { status: 504 });
    case "Status":
      return fault.status === 500
        ? Response.json({ ok: false, error: "fatal_error" }, { status: 500 })
        : new Response("<html><body>502 Bad Gateway</body></html>", {
            status: 502,
            headers: { "content-type": "text/html" },
          });
    default:
      return fault satisfies never;
  }
};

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
    throw new SlackError({ code: "not_authed" });
  }
  if (held.revoked) {
    throw new SlackError({ code: "token_revoked" });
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
    const held =
      token === undefined
        ? undefined
        : context.state.workspace.tokens.get(token);
    return Response.json(
      { ok: true, ...body },
      held === undefined
        ? undefined
        : { headers: { "x-oauth-scopes": held.scopes.join(",") } }
    );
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
  const read = await readParams(request, url).then(
    (params) => ({ params }),
    (error: unknown) => {
      if (error instanceof SlackError) {
        return { error: error.code };
      }
      throw error;
    }
  );
  if ("error" in read) {
    return slackError(read.error);
  }
  const { params } = read;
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
  const chaotic = await chaosResponse(deps, name, now);
  if (chaotic !== undefined) {
    return chaotic;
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
    return rateLimited(retryAfter);
  }
  if (pacedOut(state.harness.pacing, name, now)) {
    return rateLimited(1);
  }
  const verdict = throttleFor(state.harness, name, now);
  if (verdict._tag === "Wait") {
    return rateLimited(verdict.retryAfterSeconds);
  }
  const maxObjects = Math.min(
    verdict._tag === "Clamped" ? verdict.maxObjects : Number.POSITIVE_INFINITY,
    chaosPageLimit(state.harness.chaos, name) ?? Number.POSITIVE_INFINITY
  );
  const context: MethodContext = {
    state,
    params: Number.isFinite(maxObjects)
      ? clampLimit(params, maxObjects)
      : params,
    now,
    request,
    url,
    emit: (emitted) => deps.emit(emitted, now),
  };
  return run(method, context, token);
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

const FILE_PATHS = ["/files-pri/", "/files-tmb/"] as const;

const downloadFile = async (
  { state }: RouteDeps,
  request: Request,
  url: URL,
  prefix: (typeof FILE_PATHS)[number]
) => {
  const { cdn } = state.harness;
  const delay = cdnDelay(cdn, state.harness.fileLatencyMs);
  if (delay > 0) {
    await Bun.sleep(delay);
  }
  const id = url.pathname.slice(prefix.length);
  if (expiredRequest(state.workspace.files.get(id), url)) {
    return signInPage(url.origin);
  }
  const fault = cdnFault(cdn);
  if (fault !== undefined) {
    return faultResponse(fault);
  }
  return serveFile(
    state.workspace,
    id,
    request.headers.get("range"),
    prefix === "/files-tmb/"
  );
};

export const handle = (
  deps: RouteDeps,
  request: Request
): Response | undefined | Promise<Response | undefined> => {
  const url = new URL(request.url);
  if (url.pathname.startsWith("/api/")) {
    return callMethod(deps, request, url);
  }
  if (url.pathname.startsWith("/upload/")) {
    return receiveUpload(
      deps.state.workspace,
      url.pathname.slice("/upload/".length),
      request
    );
  }
  const filePath = FILE_PATHS.find((prefix) => url.pathname.startsWith(prefix));
  if (filePath !== undefined) {
    return downloadFile(deps, request, url, filePath);
  }
  if (url.pathname === "/signin") {
    return signInHtml();
  }
  if (url.pathname === "/socket") {
    return upgradeSocket(deps, request, url);
  }
  if (url.pathname === "/oauth/v2/authorize") {
    return authorize(deps.state.consent, deps.state.config, url);
  }
  if (url.pathname === OPENID_AUTHORIZE_PATH) {
    return authorize(deps.state.consent, deps.state.config, url, "openid");
  }
  if (url.pathname === OPENID_DISCOVERY_PATH) {
    return Response.json(openIdDiscovery(url.origin));
  }
  if (url.pathname === OPENID_KEYS_PATH) {
    return Response.json(openIdKeys());
  }
  return new Response("not found", { status: 404 });
};
