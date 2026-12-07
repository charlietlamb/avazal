import {
  afterAll,
  afterEach,
  beforeAll,
  expect,
  setSystemTime,
  test,
} from "bun:test";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { genericOAuth } from "better-auth/plugins";
import { desktopLink } from "../src/desktop-link";

const providers = ["gmail", "slack", "tunneled"] as const;
const EMAIL = "desk@avazal.test";

let handler: (request: Request) => Promise<Response> = () =>
  Promise.resolve(new Response(null, { status: 503 }));

const fakeProvider = (request: Request) => {
  const { pathname } = new URL(request.url);
  if (pathname === "/fake/token") {
    return Response.json({
      access_token: "fake-access",
      token_type: "bearer",
      expires_in: 3600,
    });
  }
  return Response.json({
    id: "tunneled-user",
    email: EMAIL,
    name: "Desk",
    email_verified: true,
  });
};

const server = Bun.serve({
  port: 0,
  fetch: (request) =>
    new URL(request.url).pathname.startsWith("/fake/")
      ? fakeProvider(request)
      : handler(request),
});
const tunnelServer = Bun.serve({
  port: 0,
  fetch: (request) => handler(request),
});
const origin = `http://127.0.0.1:${server.port}`;
const tunnel = `http://localhost:${tunnelServer.port}`;
let cookie = "";
const verification: Record<string, unknown>[] = [];

const oauthProvider = (providerId: string) =>
  providerId === "tunneled"
    ? {
        providerId,
        clientId: "tunneled-client",
        clientSecret: "tunneled-secret",
        authorizationUrl: `${origin}/fake/authorize`,
        tokenUrl: `${origin}/fake/token`,
        userInfoUrl: `${origin}/fake/userinfo`,
        redirectURI: `${tunnel}/api/auth/oauth2/callback/tunneled`,
        scopes: ["identity"],
      }
    : {
        providerId,
        clientId: `${providerId}-client`,
        clientSecret: `${providerId}-secret`,
        authorizationUrl: `https://${providerId}.test/authorize`,
        tokenUrl: `https://${providerId}.test/token`,
        scopes: ["identity"],
      };

beforeAll(async () => {
  const auth = betterAuth({
    baseURL: origin,
    trustedOrigins: [tunnel],
    secret: "desktop-link-test-secret-desktop-link-test",
    database: memoryAdapter({
      user: [],
      session: [],
      account: [],
      verification,
    }),
    emailAndPassword: { enabled: true },
    plugins: [
      genericOAuth({ config: providers.map(oauthProvider) }),
      desktopLink({
        linkOrigins: { tunneled: tunnel },
        now: () => Date.now(),
        providerIds: [...providers],
      }),
    ],
  });
  handler = auth.handler;
  const signUp = await fetch(`${origin}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({
      email: EMAIL,
      password: "desktop-link-password",
      name: "Desk",
    }),
  });
  cookie = signUp.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .join("; ");
});

afterEach(() => {
  setSystemTime();
});

afterAll(() => {
  server.stop(true);
  tunnelServer.stop(true);
});

const requestTicket = (body: Record<string, unknown>) =>
  fetch(`${origin}/api/auth/desktop/link-ticket`, {
    method: "POST",
    headers: { origin, cookie, "content-type": "application/json" },
    body: JSON.stringify({
      callbackPath: "/w/chat",
      errorPath: "/connect-result",
      ...body,
    }),
  });

const ticketFor = async (body: Record<string, unknown>) => {
  const response = await requestTicket(body);
  expect(response.status).toBe(200);
  const { ticket } = (await response.json()) as { ticket: string };
  return ticket;
};

const openLink = (ticket: string) =>
  fetch(`${origin}/api/auth/desktop/link?ticket=${ticket}`, {
    redirect: "manual",
  });

const locationOf = (response: Response) =>
  new URL(response.headers.get("location") ?? "about:blank");

const cookiesOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .join("; ");

const authorizeHost = (response: Response) =>
  new URL(response.headers.get("location") ?? "about:blank").host;

test("a ticket for an allowed provider starts that provider's link", async () => {
  const response = await openLink(await ticketFor({ providerId: "slack" }));
  expect(response.status).toBe(302);
  expect(authorizeHost(response)).toBe("slack.test");
  const authorize = new URL(response.headers.get("location") ?? "");
  expect(authorize.searchParams.get("client_id")).toBe("slack-client");
});

test("a ticket without a provider links the first allowed provider", async () => {
  const response = await openLink(await ticketFor({}));
  expect(response.status).toBe(302);
  expect(authorizeHost(response)).toBe("gmail.test");
});

test("a provider outside the allowed list gets no ticket", async () => {
  const response = await requestTicket({ providerId: "github" });
  expect(response.status).toBe(400);
});

test("a forged Host never receives the session the link replays", async () => {
  const received: string[] = [];
  const elsewhere = Bun.serve({
    port: 0,
    fetch: (request) => {
      received.push(request.headers.get("cookie") ?? "");
      return Response.json({ url: "https://elsewhere.test" });
    },
  });
  const ticket = await ticketFor({ providerId: "slack" });
  const response = await fetch(
    `${origin}/api/auth/desktop/link?ticket=${ticket}`,
    { redirect: "manual", headers: { host: `127.0.0.1:${elsewhere.port}` } }
  );
  elsewhere.stop(true);
  expect(received).toEqual([]);
  expect(authorizeHost(response)).toBe("slack.test");
});

test("a ticket links only once", async () => {
  const ticket = await ticketFor({ providerId: "slack" });
  expect((await openLink(ticket)).status).toBe(302);
  expect((await openLink(ticket)).status).toBe(404);
});

test("a ticket expires after a minute", async () => {
  const ticket = await ticketFor({ providerId: "slack" });
  setSystemTime(new Date(Date.now() + 61_000));
  expect((await openLink(ticket)).status).toBe(404);
});

test("a malformed stored ticket reads as expired", async () => {
  const ticket = "malformed-ticket";
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(ticket)
  );
  verification.push({
    id: "malformed",
    identifier: `desktop-link:${Buffer.from(digest).toString("base64url")}`,
    value: "{not json",
    expiresAt: new Date(Date.now() + 60_000),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  expect((await openLink(ticket)).status).toBe(404);
});

test("a ticket needs a signed-in session", async () => {
  const response = await fetch(`${origin}/api/auth/desktop/link-ticket`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ callbackPath: "/w/chat", errorPath: "/" }),
  });
  expect(response.status).toBe(401);
});

test("a link hopped to another origin returns to the app origin", async () => {
  const hop = await openLink(await ticketFor({ providerId: "tunneled" }));
  expect(hop.status).toBe(302);
  expect(locationOf(hop).origin).toBe(tunnel);
  const started = await fetch(locationOf(hop), { redirect: "manual" });
  expect(started.status).toBe(302);
  const state = locationOf(started).searchParams.get("state") ?? "";
  const callback = new URL(`${tunnel}/api/auth/oauth2/callback/tunneled`);
  callback.searchParams.set("code", "fake-code");
  callback.searchParams.set("state", state);
  const finished = await fetch(callback, {
    headers: { cookie: cookiesOf(started) },
    redirect: "manual",
  });
  expect(finished.status).toBe(302);
  expect(finished.headers.get("location")).toBe(
    `${origin}/desktop/return?next=%2Fw%2Fchat`
  );
});

test("a web link hopped to another origin returns to the page that started it", async () => {
  const issued = await fetch(`${origin}/api/auth/desktop/link-ticket`, {
    method: "POST",
    headers: { origin: tunnel, cookie, "content-type": "application/json" },
    body: JSON.stringify({
      providerId: "tunneled",
      returnTo: "web",
      callbackPath: "/w/chat",
      errorPath: "/connect-result",
    }),
  });
  const { ticket } = (await issued.json()) as { ticket: string };
  const hop = await openLink(ticket);
  const started = await fetch(locationOf(hop), { redirect: "manual" });
  const state = locationOf(started).searchParams.get("state") ?? "";
  const callback = new URL(`${tunnel}/api/auth/oauth2/callback/tunneled`);
  callback.searchParams.set("code", "fake-code");
  callback.searchParams.set("state", state);
  const finished = await fetch(callback, {
    headers: { cookie: cookiesOf(started) },
    redirect: "manual",
  });
  expect([finished.status, finished.headers.get("location")]).toEqual([
    302,
    `${tunnel}/w/chat`,
  ]);
});
