import { bounceReport, type FakeBounce, recipientsOf } from "./bounces";
import { type CalendarState, handleCalendar, isCalendarPath } from "./calendar";
import {
  bearerOf,
  type ConsentState,
  consent,
  type Grant,
  grantFor,
  refreshedGrant,
  refreshTokenOf,
} from "./consent";
import type { Mailbox, StoredMessage } from "./mailbox";
import { parseOutgoing } from "./outgoing";
import { handlePeople, isPeoplePath, type PeopleState } from "./people";
import { handlePostmaster, type PostmasterState } from "./postmaster";
import {
  historyResource,
  historyTypeMatches,
  type MessageFormat,
  messageRef,
  messageResource,
} from "./resources";

export interface FakeRequest {
  readonly method: string;
  readonly path: string;
  readonly query: string;
}

export interface SentRaw extends StoredMessage {
  readonly raw: string;
}

export interface FakeAlias {
  readonly displayName?: string;
  readonly isDefault?: boolean;
  readonly sendAsEmail: string;
  readonly signature?: string;
  readonly verificationStatus: "accepted" | "pending";
}

interface FakeFailure {
  readonly path: string;
  readonly status: number;
}

export interface FakeState {
  readonly accessTokens: Set<string>;
  aliases: readonly FakeAlias[];
  readonly bounces: Map<string, FakeBounce>;
  readonly calendar: CalendarState;
  readonly consent: ConsentState;
  readonly failures: FakeFailure[];
  latencyMs: number;
  readonly logRequests: boolean;
  readonly mailbox: Mailbox;
  readonly people: PeopleState;
  readonly postmaster: PostmasterState;
  rateLimitedUntil: number | undefined;
  readonly requests: FakeRequest[];
  revoked: boolean;
  readonly sent: SentRaw[];
  signature: string | null;
  readonly spamSenders: Set<string>;
  readonly unsafeUrls: Set<string>;
  watchExpiration: number | undefined;
}

const API_PREFIX = "/gmail/v1/users/me";
const UPLOAD_SEND_PATH = "/upload/gmail/v1/users/me/messages/send";
const WATCH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const apiError = (code: number, status: string, message: string) =>
  Response.json(
    {
      error: {
        code,
        message,
        status,
        errors: [{ message, domain: "global", reason: status }],
      },
    },
    { status: code }
  );

const notFound = () =>
  apiError(404, "NOT_FOUND", "Requested entity was not found.");

const pageOf = <A>(items: readonly A[], url: URL, fallbackSize: number) => {
  const start = Number(url.searchParams.get("pageToken") ?? "0");
  const size = Number(url.searchParams.get("maxResults") ?? fallbackSize);
  const end = start + size;
  return {
    page: items.slice(start, end),
    nextPageToken: end < items.length ? String(end) : undefined,
  };
};

const queryBound = (query: string, operator: "after" | "before") => {
  const match = query.match(new RegExp(`${operator}:(\\d+)`));
  return match ? Number(match[1]) * 1000 : undefined;
};

const RFC822_MESSAGE_ID = /rfc822msgid:(\S+)/;

const listMessages = (state: FakeState, url: URL) => {
  const labelIds = url.searchParams.getAll("labelIds");
  const includeSpamTrash = url.searchParams.get("includeSpamTrash") === "true";
  const query = url.searchParams.get("q") ?? "";
  const after = queryBound(query, "after");
  const before = queryBound(query, "before");
  const messageId = query.match(RFC822_MESSAGE_ID)?.[1];
  const matching = state.mailbox
    .newestFirst()
    .filter((message) =>
      labelIds.every((label) => message.labelIds.includes(label))
    )
    .filter(
      (message) =>
        includeSpamTrash ||
        !message.labelIds.some((label) => label === "SPAM" || label === "TRASH")
    )
    .filter((message) => after === undefined || message.internalDate > after)
    .filter((message) => before === undefined || message.internalDate < before)
    .filter(
      (message) => messageId === undefined || message.messageId === messageId
    );
  const { page, nextPageToken } = pageOf(matching, url, 100);
  return Response.json({
    messages: page.map(messageRef),
    nextPageToken,
    resultSizeEstimate: matching.length,
  });
};

const getMessage = (state: FakeState, id: string, url: URL) => {
  const message = state.mailbox.messages.get(id);
  if (!message) {
    return notFound();
  }
  const format = (url.searchParams.get("format") ?? "full") as MessageFormat;
  return Response.json(
    messageResource(message, format, url.searchParams.getAll("metadataHeaders"))
  );
};

const getAttachment = (state: FakeState, id: string, attachmentId: string) => {
  const data = state.mailbox.messages.get(id)?.attachments[attachmentId];
  return data === undefined
    ? notFound()
    : Response.json({
        size: Buffer.from(data, "base64url").length,
        data,
      });
};

const listHistory = (state: FakeState, url: URL) => {
  const start = Number(url.searchParams.get("startHistoryId"));
  const records = state.mailbox.historySince(start);
  if (!records) {
    return notFound();
  }
  const historyTypes = url.searchParams.getAll("historyTypes");
  const matching = records.filter((record) =>
    historyTypeMatches(record.change, historyTypes)
  );
  const { page, nextPageToken } = pageOf(matching, url, 100);
  return Response.json({
    history: page.map((record) =>
      historyResource(state.mailbox, record.id, record.change)
    ),
    historyId: String(state.mailbox.historyId),
    nextPageToken,
  });
};

const readJson = async (request: Request) =>
  (await request.json()) as Record<string, unknown>;

const stringList = (value: unknown) =>
  Array.isArray(value) ? value.map(String) : [];

const ANGLE_ADDRESS = /<([^>]+)>\s*$/;

const addressOf = (header: string) =>
  (header.match(ANGLE_ADDRESS)?.[1] ?? header).trim().toLowerCase();

const senderOf = (state: FakeState, from: string | undefined) => {
  const verified = [
    state.mailbox.emailAddress,
    ...state.aliases
      .filter((alias) => alias.verificationStatus === "accepted")
      .map((alias) => alias.sendAsEmail),
  ].map(addressOf);
  return from !== undefined && verified.includes(addressOf(from))
    ? from
    : state.mailbox.emailAddress;
};

const storeOutgoing = (
  state: FakeState,
  now: number,
  raw: string,
  threadId: unknown,
  label: string
) => {
  const outgoing = parseOutgoing(raw);
  const message = state.mailbox.deliver(
    {
      from: senderOf(state, outgoing.from),
      to: outgoing.to,
      ...(outgoing.cc === undefined ? {} : { cc: outgoing.cc }),
      ...(outgoing.bcc === undefined ? {} : { bcc: outgoing.bcc }),
      headers: outgoing.headers,
      ...(outgoing.messageId === undefined
        ? {}
        : { messageId: outgoing.messageId }),
      ...(outgoing.html === undefined ? {} : { html: outgoing.html }),
      subject: outgoing.subject,
      text: outgoing.text,
      files: outgoing.files,
      raw,
      threadId: typeof threadId === "string" ? threadId : undefined,
      labelIds: [label],
    },
    now
  );
  if (label === "SENT") {
    state.sent.push({ ...message, raw });
  }
  return message;
};

const createOutgoing = async (context: RouteContext, label: string) => {
  const body = await readJson(context.request);
  const draft = (body.message ?? body) as Record<string, unknown>;
  return storeOutgoing(
    context.state,
    context.now,
    Buffer.from(String(draft.raw ?? ""), "base64url").toString(),
    draft.threadId,
    label
  );
};

const RELATED_BOUNDARY = /boundary="?([^";]+)"?/i;
const PART_HEAD = /\r?\n\r?\n/;
const PART_EDGE = /^\r?\n|\r?\n$/g;

const relatedParts = (contentType: string, body: string) => {
  const boundary = contentType.match(RELATED_BOUNDARY)?.[1] ?? "";
  return body
    .split(`--${boundary}`)
    .slice(1, -1)
    .map((part) => {
      const trimmed = part.replace(PART_EDGE, "");
      const split = trimmed.search(PART_HEAD);
      const head = trimmed.slice(0, split).toLowerCase();
      const content = trimmed.slice(split).replace(PART_HEAD, "");
      return { head, content };
    });
};

const uploadSend = async (state: FakeState, request: Request, now: number) => {
  const parts = relatedParts(
    request.headers.get("content-type") ?? "",
    await request.text()
  );
  const metadata = parts.find(({ head }) => head.includes("application/json"));
  const raw = parts.find(({ head }) => head.includes("message/rfc822"));
  if (metadata === undefined || raw === undefined) {
    return apiError(400, "INVALID_ARGUMENT", "Expected metadata and a message");
  }
  const { threadId } = JSON.parse(metadata.content) as Record<string, unknown>;
  const message = storeOutgoing(state, now, raw.content, threadId, "SENT");
  return Response.json({ ...messageRef(message), labelIds: message.labelIds });
};

interface RouteContext {
  readonly now: number;
  readonly params: readonly string[];
  readonly request: Request;
  readonly state: FakeState;
  readonly url: URL;
}

interface Route {
  readonly method: "GET" | "POST";
  readonly pattern: RegExp;
  readonly run: (context: RouteContext) => Response | Promise<Response>;
}

const profile = ({ state }: RouteContext) =>
  Response.json({
    emailAddress: state.mailbox.emailAddress,
    messagesTotal: state.mailbox.messages.size,
    threadsTotal: new Set(
      [...state.mailbox.messages.values()].map((message) => message.threadId)
    ).size,
    historyId: String(state.mailbox.historyId),
  });

const watch = ({ state, now }: RouteContext) => {
  state.watchExpiration = now + WATCH_TTL_MS;
  return Response.json({
    historyId: String(state.mailbox.historyId),
    expiration: String(state.watchExpiration),
  });
};

const stop = ({ state }: RouteContext) => {
  state.watchExpiration = undefined;
  return new Response(null, { status: 204 });
};

const createDraft = async (context: RouteContext) => {
  const message = await createOutgoing(context, "DRAFT");
  return Response.json({
    id: `r-${message.id}`,
    message: { ...messageRef(message), labelIds: message.labelIds },
  });
};

const deliverBounces = (context: RouteContext, sent: StoredMessage) => {
  for (const recipient of recipientsOf(sent)) {
    const bounce = context.state.bounces.get(recipient);
    if (bounce !== undefined) {
      context.state.mailbox.deliver(
        bounceReport(
          sent,
          recipient,
          bounce,
          context.state.mailbox.emailAddress
        ),
        context.now
      );
    }
  }
};

const send = async (context: RouteContext) => {
  const message = await createOutgoing(context, "SENT");
  deliverBounces(context, message);
  return Response.json({ ...messageRef(message), labelIds: message.labelIds });
};

const sendAs = ({ state }: RouteContext) =>
  Response.json({
    sendAs: [
      {
        sendAsEmail: state.mailbox.emailAddress,
        displayName: "",
        isPrimary: true,
        isDefault: !state.aliases.some((alias) => alias.isDefault),
        ...(state.signature === null ? {} : { signature: state.signature }),
      },
      ...state.aliases.map((alias) => ({
        displayName: "",
        isDefault: false,
        isPrimary: false,
        ...alias,
      })),
    ],
  });

const modify = async ({ state, request, params }: RouteContext) => {
  const body = await readJson(request);
  const message = state.mailbox.modify(
    params[0] ?? "",
    stringList(body.addLabelIds),
    stringList(body.removeLabelIds)
  );
  return message
    ? Response.json(messageResource(message, "minimal", []))
    : notFound();
};

const batchModify = async ({ state, request }: RouteContext) => {
  const body = await readJson(request);
  const add = stringList(body.addLabelIds);
  const remove = stringList(body.removeLabelIds);
  for (const id of stringList(body.ids)) {
    state.mailbox.modify(id, add, remove);
  }
  return new Response(null, { status: 204 });
};

const routes: readonly Route[] = [
  { method: "GET", pattern: /^\/profile$/, run: profile },
  {
    method: "GET",
    pattern: /^\/messages$/,
    run: ({ state, url }) => listMessages(state, url),
  },
  {
    method: "GET",
    pattern: /^\/history$/,
    run: ({ state, url }) => listHistory(state, url),
  },
  { method: "GET", pattern: /^\/settings\/sendAs$/, run: sendAs },
  { method: "POST", pattern: /^\/watch$/, run: watch },
  { method: "POST", pattern: /^\/stop$/, run: stop },
  { method: "POST", pattern: /^\/drafts$/, run: createDraft },
  { method: "POST", pattern: /^\/messages\/send$/, run: send },
  { method: "POST", pattern: /^\/messages\/batchModify$/, run: batchModify },
  { method: "POST", pattern: /^\/messages\/([^/]+)\/modify$/, run: modify },
  {
    method: "GET",
    pattern: /^\/messages\/([^/]+)\/attachments\/([^/]+)$/,
    run: ({ state, params }) =>
      getAttachment(state, params[0] ?? "", params[1] ?? ""),
  },
  {
    method: "GET",
    pattern: /^\/messages\/([^/]+)$/,
    run: ({ state, url, params }) => getMessage(state, params[0] ?? "", url),
  },
];

const routeApi = (
  state: FakeState,
  request: Request,
  url: URL,
  now: number
): Promise<Response> => {
  const path = url.pathname.slice(API_PREFIX.length);
  for (const route of routes) {
    const match = route.method === request.method && path.match(route.pattern);
    if (match) {
      return Promise.resolve(
        route.run({ state, request, url, now, params: match.slice(1) })
      );
    }
  }
  return Promise.resolve(notFound());
};

const base64Url = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const profileName = (email: string) => {
  const local = email.split("@")[0] ?? email;
  return local.charAt(0).toUpperCase() + local.slice(1);
};

export const subjectOf = (emailAddress: string) => `sub-${emailAddress}`;

const idToken = (email: string, clientId: string, now: number) =>
  [
    base64Url({ alg: "none", typ: "JWT" }),
    base64Url({
      iss: "https://accounts.google.com",
      aud: clientId,
      sub: subjectOf(email),
      email,
      email_verified: true,
      name: profileName(email),
      iat: Math.floor(now / 1000),
      exp: Math.floor(now / 1000) + 3600,
    }),
    "fake",
  ].join(".");

const tokenResponse = async (
  state: FakeState,
  request: Request,
  now: number
) => {
  const form = new URLSearchParams(await request.text());
  const grant = form.get("grant_type");
  if (state.revoked && grant === "refresh_token") {
    return Response.json(
      {
        error: "invalid_grant",
        error_description: "Token has been expired or revoked.",
      },
      { status: 400 }
    );
  }
  if (grant === "authorization_code" && state.revoked) {
    state.revoked = false;
    state.accessTokens.clear();
  }
  const owner = state.mailbox.emailAddress;
  const granted: Grant =
    grant === "authorization_code"
      ? grantFor(state.consent, owner, form.get("code"))
      : refreshedGrant(state.consent, owner, form.get("refresh_token"));
  const accessToken = `fake-access-${state.consent.tokens.size + 1}`;
  state.accessTokens.add(accessToken);
  state.consent.tokens.set(accessToken, granted);
  return Response.json({
    access_token: accessToken,
    expires_in: 3599,
    token_type: "Bearer",
    scope: granted.scopes.join(" "),
    ...(grant === "authorization_code"
      ? {
          refresh_token: refreshTokenOf(granted.email),
          id_token: idToken(granted.email, form.get("client_id") ?? "", now),
        }
      : {}),
  });
};

const authorized = (state: FakeState, request: Request) => {
  const token = request.headers.get("authorization")?.replace("Bearer ", "");
  return !state.revoked && token !== undefined && state.accessTokens.has(token);
};

const guarded = (
  state: FakeState,
  request: Request,
  now: number,
  run: () => Promise<Response>
) => {
  if (!authorized(state, request)) {
    return Promise.resolve(
      apiError(
        401,
        "UNAUTHENTICATED",
        "Request had invalid authentication credentials."
      )
    );
  }
  if (state.rateLimitedUntil !== undefined && now < state.rateLimitedUntil) {
    const retryAt = new Date(state.rateLimitedUntil).toISOString();
    return Promise.resolve(
      apiError(
        429,
        "RESOURCE_EXHAUSTED",
        `User-rate limit exceeded.  Retry after ${retryAt}`
      )
    );
  }
  return run();
};

const CONTENT_ID = /^Content-ID: ?(.*)$/im;
const REQUEST_LINE = /^(GET|POST) (\S+)/m;
const BOUNDARY = /boundary=(.+)$/;
const ANGLE_BRACKETS = /[<>]/g;

const batchParts = (body: string, boundary: string) =>
  body
    .split(`--${boundary}`)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part !== "--")
    .map((part) => {
      const contentId = part.match(CONTENT_ID)?.[1]?.trim() ?? "";
      const requestLine = part.match(REQUEST_LINE);
      return {
        contentId,
        method: requestLine?.[1] ?? "GET",
        path: requestLine?.[2] ?? "/",
      };
    });

const batchResponse = async (
  state: FakeState,
  request: Request,
  now: number
) => {
  const boundary =
    request.headers.get("content-type")?.match(BOUNDARY)?.[1] ?? "";
  const parts = batchParts(await request.text(), boundary);
  const responseBoundary = "batch_fake";
  const rendered = await Promise.all(
    parts.map(async (part) => {
      const url = new URL(part.path, "http://fake.local");
      state.requests.push({
        method: part.method,
        path: url.pathname,
        query: url.search,
      });
      const response = await routeApi(
        state,
        new Request(url, { method: part.method }),
        url,
        now
      );
      return [
        `--${responseBoundary}`,
        "Content-Type: application/http",
        `Content-ID: <response-${part.contentId.replace(ANGLE_BRACKETS, "")}>`,
        "",
        `HTTP/1.1 ${response.status} ${response.statusText || "OK"}`,
        "Content-Type: application/json; charset=UTF-8",
        "",
        await response.text(),
      ].join("\r\n");
    })
  );
  return new Response(`${rendered.join("\r\n")}\r\n--${responseBoundary}--`, {
    headers: {
      "content-type": `multipart/mixed; boundary=${responseBoundary}`,
    },
  });
};

const takeFailure = (state: FakeState, path: string) => {
  const index = state.failures.findIndex((failure) => failure.path === path);
  return index === -1 ? undefined : state.failures.splice(index, 1)[0];
};

const WEB_RISK_TTL_MS = 30 * 60 * 1000;

const webRiskSearch = (
  state: FakeState,
  request: Request,
  url: URL,
  now: number
) => {
  if (request.headers.get("x-goog-api-key") === null) {
    return apiError(
      403,
      "PERMISSION_DENIED",
      "Method doesn't allow unregistered callers."
    );
  }
  const uri = url.searchParams.get("uri") ?? "";
  return state.unsafeUrls.has(uri)
    ? Response.json({
        threat: {
          threatTypes: ["MALWARE"],
          expireTime: new Date(now + WEB_RISK_TTL_MS).toISOString(),
        },
      })
    : Response.json({});
};

const identityRoute = (
  state: FakeState,
  request: Request,
  url: URL,
  now: number
): Promise<Response> | undefined => {
  if (url.pathname === "/token" && request.method === "POST") {
    state.requests.push({ method: "POST", path: url.pathname, query: "" });
    return tokenResponse(state, request, now);
  }
  if (url.pathname === "/revoke" && request.method === "POST") {
    state.requests.push({ method: "POST", path: url.pathname, query: "" });
    return Promise.resolve(new Response(null, { status: 200 }));
  }
  if (url.pathname === "/o/oauth2/v2/auth" && request.method === "GET") {
    const redirect = consent(state.consent, state.mailbox.emailAddress, url);
    return Promise.resolve(Response.redirect(redirect.toString(), 302));
  }
  if (url.pathname === "/userinfo" && request.method === "GET") {
    const email =
      state.consent.tokens.get(bearerOf(request) ?? "")?.email ??
      state.mailbox.emailAddress;
    return guarded(state, request, now, () =>
      Promise.resolve(
        Response.json({
          sub: subjectOf(email),
          email,
          email_verified: true,
          name: profileName(email),
        })
      )
    );
  }
  return;
};

const googleApi = (
  state: FakeState,
  request: Request,
  url: URL,
  now: number
) => {
  state.requests.push({
    method: request.method,
    path: url.pathname,
    query: url.search,
  });
  if (state.logRequests) {
    console.info(`google fake ${request.method} ${url.pathname}${url.search}`);
  }
  const failure = takeFailure(state, url.pathname);
  if (failure !== undefined) {
    return Promise.resolve(
      apiError(failure.status, "UNAVAILABLE", "The service is unavailable.")
    );
  }
  return guarded(state, request, now, async () =>
    isPeoplePath(url.pathname)
      ? handlePeople(state.people, request, url)
      : await handleCalendar(state.calendar, request, url, now)
  );
};

export const handle = (state: FakeState, request: Request, now: number) => {
  const url = new URL(request.url);
  const identity = identityRoute(state, request, url, now);
  if (identity) {
    return identity;
  }
  if (url.pathname.startsWith("/v2/domains")) {
    state.requests.push({
      method: request.method,
      path: url.pathname,
      query: url.search,
    });
    return handlePostmaster(
      state.postmaster,
      authorized(state, request)
        ? state.consent.tokens.get(bearerOf(request) ?? "")
        : undefined,
      request,
      url
    );
  }
  if (url.pathname === "/v1/uris:search" && request.method === "GET") {
    state.requests.push({
      method: "GET",
      path: url.pathname,
      query: url.search,
    });
    return Promise.resolve(webRiskSearch(state, request, url, now));
  }
  if (url.pathname === "/batch/gmail/v1" && request.method === "POST") {
    return guarded(state, request, now, () =>
      batchResponse(state, request, now)
    );
  }
  if (url.pathname === UPLOAD_SEND_PATH && request.method === "POST") {
    state.requests.push({
      method: "POST",
      path: url.pathname,
      query: url.search,
    });
    if (url.searchParams.get("uploadType") !== "multipart") {
      return Promise.resolve(
        apiError(400, "INVALID_ARGUMENT", "Expected uploadType=multipart")
      );
    }
    return guarded(state, request, now, () => uploadSend(state, request, now));
  }
  if (isCalendarPath(url.pathname) || isPeoplePath(url.pathname)) {
    return googleApi(state, request, url, now);
  }
  if (url.pathname.startsWith(API_PREFIX)) {
    state.requests.push({
      method: request.method,
      path: url.pathname,
      query: url.search,
    });
    const failure = takeFailure(state, url.pathname.slice(API_PREFIX.length));
    if (failure !== undefined) {
      return Promise.resolve(
        apiError(failure.status, "UNAVAILABLE", "The service is unavailable.")
      );
    }
    return guarded(state, request, now, () =>
      routeApi(state, request, url, now)
    );
  }
  return Promise.resolve(notFound());
};
