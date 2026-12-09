import { createHash } from "node:crypto";
import { Redacted, Schema } from "effect";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { withSecurityHeaders } from "../../src/http/security-headers";
import {
  CALLBACK,
  STAFF_ORIGIN,
  type StaffConfig,
} from "../../src/staff/config";
import { GOOGLE_ISSUER } from "../../src/staff/google";
import {
  utcWindow,
  WORKSPACE_PAGE_SIZE,
  type Workspace,
} from "../../src/staff/metrics-schema";
import { encodeCursor } from "../../src/staff/opaque-id";
import { withStaff } from "../../src/staff/route";

const callbackStart = new Date("2026-05-14T10:00:00Z");
const tokenIssuedAt = new Date(callbackStart.getTime() + 1000);
const exchangeFinishedAt = new Date(tokenIssuedAt.getTime() + 1000);
const staffSubject = "101234567890123456789";
const rejectedSubject = "109876543210987654321";
const config: StaffConfig = {
  allowed: new Set([staffSubject]),
  clientId: "synthetic.apps.googleusercontent.com",
  clientSecret: Redacted.make("synthetic-secret"),
  database: Redacted.make("unused"),
  key: Buffer.alloc(32, 17),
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
  scenario: Schema.Literal("allowed", "denied", "unavailable"),
  url: Schema.String,
});
const Code = Schema.Tuple(Schema.String, Schema.String);
const decode = Schema.decodeUnknownSync(Schema.parseJson(RequestData));
const decodeCode = Schema.decodeUnknownSync(Schema.parseJson(Code));

const input = decode(process.argv[2]);
const request = new Request(input.url, {
  headers: input.headers,
  method: input.method,
});
const url = new URL(request.url);
let now =
  url.origin === STAFF_ORIGIN && url.pathname === CALLBACK
    ? callbackStart
    : exchangeFinishedAt;

const authorize = () => {
  const state = url.searchParams.get("state");
  const nonce = url.searchParams.get("nonce");
  const challenge = url.searchParams.get("code_challenge");
  if (
    !(state && nonce && challenge) ||
    url.pathname !== "/o/oauth2/v2/auth" ||
    url.searchParams.get("client_id") !== config.clientId ||
    url.searchParams.get("redirect_uri") !==
      new URL(CALLBACK, STAFF_ORIGIN).href ||
    request.headers.has("cookie") ||
    request.headers.has("referer")
  ) {
    return new Response(null, { status: 400 });
  }
  const callback = new URL(CALLBACK, STAFF_ORIGIN);
  callback.searchParams.set("state", state);
  callback.searchParams.set(
    "code",
    Buffer.from(JSON.stringify([nonce, challenge])).toString("base64url")
  );
  return Response.redirect(callback);
};

const fakeGoogle = async () => {
  const { privateKey, publicKey } = await generateKeyPair("RS256", {
    extractable: true,
  });
  const jwk = await exportJWK(publicKey);
  const localFetch: typeof fetch = Object.assign(
    async (target: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const href = String(target);
      if (href === "https://www.googleapis.com/oauth2/v3/certs") {
        return Response.json({
          keys: [{ ...jwk, alg: "RS256", kid: "fixture" }],
        });
      }
      if (
        href !== "https://oauth2.googleapis.com/token" ||
        init?.method !== "POST"
      ) {
        throw new Error("Unexpected upstream request in staff browser fixture");
      }
      if (!(init.body instanceof URLSearchParams)) {
        return new Response(null, { status: 400 });
      }
      const [nonce, challenge] = decodeCode(
        Buffer.from(init.body.get("code") ?? "", "base64url").toString()
      );
      const verifier = init.body.get("code_verifier") ?? "";
      if (
        createHash("sha256").update(verifier).digest("base64url") !== challenge
      ) {
        return new Response(null, { status: 400 });
      }
      const issued = tokenIssuedAt.getTime() / 1000;
      const token = await new SignJWT({
        email: "synthetic@avazal.com",
        email_verified: true,
        hd: "avazal.com",
        nonce,
      })
        .setProtectedHeader({ alg: "RS256", kid: "fixture" })
        .setIssuer(GOOGLE_ISSUER)
        .setAudience(config.clientId)
        .setSubject(
          input.scenario === "denied" ? rejectedSubject : staffSubject
        )
        .setIssuedAt(issued)
        .setExpirationTime(issued + 300)
        .sign(privateKey);
      now = exchangeFinishedAt;
      return Response.json({ id_token: token });
    },
    { preconnect: () => undefined }
  );
  globalThis.fetch = localFetch;
};

const staff = withSecurityHeaders(
  withStaff(
    {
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
    () => Promise.resolve(new Response(null, { status: 404 }))
  )
);
if (url.origin === STAFF_ORIGIN && url.pathname === CALLBACK) {
  await fakeGoogle();
}
const result =
  url.origin === GOOGLE_ISSUER ? authorize() : await staff(request);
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
