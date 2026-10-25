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

const providers = ["gmail", "slack"] as const;

const oauthProvider = (providerId: string) => ({
  providerId,
  clientId: `${providerId}-client`,
  clientSecret: `${providerId}-secret`,
  authorizationUrl: `https://${providerId}.test/authorize`,
  tokenUrl: `https://${providerId}.test/token`,
  scopes: ["identity"],
});

let handler: (request: Request) => Promise<Response> = () =>
  Promise.resolve(new Response(null, { status: 503 }));
const server = Bun.serve({ port: 0, fetch: (request) => handler(request) });
const origin = `http://127.0.0.1:${server.port}`;
let cookie = "";

beforeAll(async () => {
  const auth = betterAuth({
    baseURL: origin,
    secret: "desktop-link-test-secret-desktop-link-test",
    database: memoryAdapter({
      user: [],
      session: [],
      account: [],
      verification: [],
    }),
    emailAndPassword: { enabled: true },
    plugins: [
      genericOAuth({ config: providers.map(oauthProvider) }),
      desktopLink({ now: () => Date.now(), providerIds: [...providers] }),
    ],
  });
  handler = auth.handler;
  const signUp = await fetch(`${origin}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({
      email: "desk@avazal.test",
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
});

const requestTicket = (body: Record<string, unknown>) =>
  fetch(`${origin}/api/auth/desktop/link-ticket`, {
    method: "POST",
    headers: { origin, cookie, "content-type": "application/json" },
    body: JSON.stringify({
      callbackPath: "/chat",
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

test("a ticket needs a signed-in session", async () => {
  const response = await fetch(`${origin}/api/auth/desktop/link-ticket`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ callbackPath: "/chat", errorPath: "/" }),
  });
  expect(response.status).toBe(401);
});
