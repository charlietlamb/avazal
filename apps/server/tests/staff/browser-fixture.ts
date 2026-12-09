import { createHash } from "node:crypto";
import { Redacted, Schema } from "effect";
import { withSecurityHeaders } from "../../src/http/security-headers";
import { APP_SIGN_IN, type StaffConfig } from "../../src/staff/config";
import {
  utcWindow,
  WORKSPACE_PAGE_SIZE,
  type Workspace,
} from "../../src/staff/metrics-schema";
import { encodeCursor } from "../../src/staff/opaque-id";
import { withStaff } from "../../src/staff/route";

const now = new Date("2026-05-14T10:00:00Z");
const config: StaffConfig = {
  cursorKey: Buffer.alloc(32, 17),
  database: Redacted.make("unused"),
};
const stores = Array.from(
  { length: 11 },
  (_, i): Workspace => ({
    id: `synthetic-private-workspace-${i + 1}`,
    members: 12 + i * 3,
    providers: i < 6 ? 2 : 1,
    active: i < 6 ? 2 : 1,
    channels: i < 6 ? 3 + i : 0,
    repositories: 1 + i,
    messages: i < 6 ? 120 + i * 17 : 0,
    externalEvents: 4 + i * 4,
    inboxCreated: 2 + i,
    inboxMarkedDone: i,
    notifications: i < 6 ? i + 1 : null,
  })
);

const RequestData = Schema.Struct({
  headers: Schema.Record({ key: Schema.String, value: Schema.String }),
  method: Schema.String,
  postData: Schema.optional(Schema.String),
  scenario: Schema.Literal("available", "unavailable"),
  url: Schema.String,
});
const decode = Schema.decodeUnknownSync(Schema.parseJson(RequestData));

const input = decode(process.argv[2]);
const request = new Request(input.url, {
  headers: input.headers,
  method: input.method,
  body: input.postData,
});

const providerUrl = "https://accounts.google.com/o/oauth2/v2/auth";
const callbackUrl = new URL("/api/auth/callback/google", APP_SIGN_IN).href;
const oauthCookie = "__Host-test-oauth";
const appCookie = "__Host-test-app";
const dashboardCookie = "__Host-test-staff";
const token = "t".repeat(32);
const sessionCookie = (name: string, value: string) =>
  `${name}=${value}; Secure; HttpOnly; SameSite=Lax; Path=/`;

const staff = withSecurityHeaders(
  withStaff(
    {
      api: {
        user: (headers) => {
          const cookies = headers.get("cookie") ?? "";
          if (
            cookies.includes(`${appCookie}=allowed`) ||
            cookies.includes(`${dashboardCookie}=allowed`)
          ) {
            return Promise.resolve({
              email: "synthetic@avazal.com",
              emailVerified: true,
            });
          }
          if (cookies.includes(`${appCookie}=denied`)) {
            return Promise.resolve({
              email: "synthetic@avazal.com.example",
              emailVerified: true,
            });
          }
          return Promise.resolve(undefined);
        },
        start: async () =>
          new Response(null, {
            headers: {
              location: providerUrl,
              "set-cookie": sessionCookie(oauthCookie, "pending"),
            },
          }),
        issue: async () => ({ token }),
        accept: async (value) =>
          value === token
            ? new Response(null, {
                headers: {
                  "set-cookie": sessionCookie(dashboardCookie, "allowed"),
                },
              })
            : new Response(null, { status: 403 }),
        signOut: async () =>
          new Response(null, {
            headers: {
              "set-cookie": `${sessionCookie(dashboardCookie, "")}; Max-Age=0`,
            },
          }),
      },
      audit: () => Promise.resolve(),
      config,
      now: () => now,
      read: async (_, after) => {
        if (input.scenario === "unavailable") {
          return;
        }
        const page = after
          ? stores.slice(WORKSPACE_PAGE_SIZE)
          : stores.slice(0, WORKSPACE_PAGE_SIZE);
        return {
          overview: { workspaces: stores.length, users: 248, milestones: 264 },
          window: utcWindow(now),
          workspaces: page.map((workspace) => ({
            ...workspace,
            id: createHash("sha256")
              .update(workspace.id)
              .digest("hex")
              .slice(0, 16),
          })),
          ...(!after && stores.length > WORKSPACE_PAGE_SIZE
            ? { next: await encodeCursor(config, WORKSPACE_PAGE_SIZE, now) }
            : {}),
        };
      },
    },
    (incoming) => {
      if (incoming.method === "GET" && incoming.url === providerUrl) {
        return Promise.resolve(Response.redirect(callbackUrl, 303));
      }
      if (
        incoming.method === "GET" &&
        incoming.url === callbackUrl &&
        incoming.headers.get("cookie")?.includes(`${oauthCookie}=pending`)
      ) {
        return Promise.resolve(
          new Response(null, {
            status: 303,
            headers: {
              location: APP_SIGN_IN,
              "set-cookie": sessionCookie(appCookie, "allowed"),
            },
          })
        );
      }
      return Promise.resolve(new Response(null, { status: 404 }));
    }
  )
);
const result = await staff(request);
process.stdout.write(
  JSON.stringify({
    body: Buffer.from(await result.arrayBuffer()).toString("base64"),
    responseCode: result.status,
    responseHeaders: [...result.headers].map(([name, value]) => ({
      name,
      value,
    })),
  })
);
