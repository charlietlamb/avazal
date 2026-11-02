import { expect } from "bun:test";
import { Auth } from "@avazal/auth";
import { browserSession } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { ConfigProvider, Effect, Option } from "effect";
import { apiClient, apiWithoutWorker } from "./api-client";
import { signUpAndOpen } from "./worker-harness";

const API_ORIGIN = "http://127.0.0.1:3003";
const WEB_URL = "http://localhost:3005";
const ROUTINE_ID = "trig_test";
const ROUTINE_TOKEN = "sk-ant-oat01-test";
const SESSION_URL = "https://claude.ai/code/session_test";
const PROMPT = "Add a Copy link item to the message hover menu";
const CHANGE_REQUEST_ID = /^creq_/;

interface FiredRequest {
  readonly authorization: string | null;
  readonly path: string;
  readonly text: string;
  readonly version: string | null;
}

const routineFake = (reply: () => Response) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const fired: FiredRequest[] = [];
      const server = Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        fetch: async (request) => {
          const body = (await request.json()) as { readonly text: string };
          fired.push({
            path: new URL(request.url).pathname,
            authorization: request.headers.get("authorization"),
            version: request.headers.get("anthropic-version"),
            text: body.text,
          });
          return reply();
        },
      });
      return { server, fired, url: `http://127.0.0.1:${server.port}` };
    }),
    ({ server }) => Effect.promise(() => server.stop(true))
  );

const started = () =>
  Response.json({
    type: "routine_fire",
    claude_code_session_id: "session_test",
    claude_code_session_url: SESSION_URL,
  });

const member = (slug: string) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const session = browserSession(
      (request) => auth.handler(request),
      API_ORIGIN,
      WEB_URL
    );
    const email = `${slug}@${slug}.test`;
    const opened = yield* signUpAndOpen(session, email);
    const organizationId = Option.match(opened, {
      onNone: () => "",
      onSome: (found) => found.organizationId,
    });
    return { session, email, organizationId };
  });

const configured = (entries: Readonly<Record<string, string>>) =>
  Effect.withConfigProvider(
    ConfigProvider.fromMap(new Map(Object.entries(entries))).pipe(
      ConfigProvider.orElse(() => ConfigProvider.fromEnv())
    )
  );

const routineConfig = (apiUrl: string, organizationIds: string) => ({
  CLAUDE_ROUTINE_API_URL: apiUrl,
  CLAUDE_ROUTINE_ID: ROUTINE_ID,
  CLAUDE_ROUTINE_TOKEN: ROUTINE_TOKEN,
  CHANGE_REQUESTS_ORGANIZATION_IDS: organizationIds,
});

const start = (prompt: string) => ({
  method: "POST",
  body: JSON.stringify({ prompt }),
});

it.live(apiWithoutWorker(), 60_000)("change requests api", (it) => {
  it.effect("starts the routine once with the request and requester", () =>
    Effect.gen(function* () {
      const fake = yield* routineFake(started);
      const { session, email, organizationId } = yield* member("maya");
      const call = yield* apiClient(session).pipe(
        configured(routineConfig(fake.url, organizationId))
      );

      const access = yield* call("/v1/change-requests/access");
      const response = yield* call("/v1/change-requests", start(PROMPT));

      expect(access).toEqual({ status: 200, body: { available: true } });
      expect(response.status).toBe(201);
      expect(response.body.sessionUrl).toBe(SESSION_URL);
      expect(response.body.id).toMatch(CHANGE_REQUEST_ID);
      expect(fake.fired).toHaveLength(1);
      expect(fake.fired[0]).toEqual({
        path: `/v1/claude_code/routines/${ROUTINE_ID}/fire`,
        authorization: `Bearer ${ROUTINE_TOKEN}`,
        version: "2026-10-21",
        text: [
          `Change request: ${response.body.id}`,
          `Branch: claude/cr-${response.body.id}`,
          `Requested by: Owner <${email}>`,
          "",
          "Request:",
          PROMPT,
        ].join("\n"),
      });
    }).pipe(Effect.scoped)
  );

  it.effect("is hidden from organizations that aren't allowed", () =>
    Effect.gen(function* () {
      const fake = yield* routineFake(started);
      const { session } = yield* member("stranger");
      const call = yield* apiClient(session).pipe(
        configured(routineConfig(fake.url, "org_someone_else"))
      );

      expect(yield* call("/v1/change-requests/access")).toEqual({
        status: 200,
        body: { available: false },
      });
      expect((yield* call("/v1/change-requests", start(PROMPT))).status).toBe(
        404
      );
      expect(fake.fired).toHaveLength(0);
    }).pipe(Effect.scoped)
  );

  it.effect("is unavailable until the routine is configured", () =>
    Effect.gen(function* () {
      const { session, organizationId } = yield* member("unset");
      const call = yield* apiClient(session).pipe(
        configured({
          CLAUDE_ROUTINE_TOKEN: "",
          CHANGE_REQUESTS_ORGANIZATION_IDS: organizationId,
        })
      );

      expect(yield* call("/v1/change-requests/access")).toEqual({
        status: 200,
        body: { available: false },
      });
    }).pipe(Effect.scoped)
  );

  it.effect("passes the routine's rate limit back without retrying", () =>
    Effect.gen(function* () {
      const fake = yield* routineFake(
        () =>
          new Response(JSON.stringify({ type: "error" }), {
            status: 429,
            headers: { "retry-after": "120" },
          })
      );
      const { session, organizationId } = yield* member("busy");
      const call = yield* apiClient(session).pipe(
        configured(routineConfig(fake.url, organizationId))
      );

      const response = yield* call("/v1/change-requests", start(PROMPT));

      expect(response.status).toBe(429);
      expect(response.body.retryAfterSeconds).toBe(120);
      expect(fake.fired).toHaveLength(1);
    }).pipe(Effect.scoped)
  );

  it.effect("reports a failing routine without firing it again", () =>
    Effect.gen(function* () {
      const fake = yield* routineFake(
        () => new Response("{}", { status: 500 })
      );
      const { session, organizationId } = yield* member("broken");
      const call = yield* apiClient(session).pipe(
        configured(routineConfig(fake.url, organizationId))
      );

      const response = yield* call("/v1/change-requests", start(PROMPT));

      expect(response.status).toBe(503);
      expect(fake.fired).toHaveLength(1);
    }).pipe(Effect.scoped)
  );

  it.effect("rejects requests that are too short", () =>
    Effect.gen(function* () {
      const fake = yield* routineFake(started);
      const { session, organizationId } = yield* member("terse");
      const call = yield* apiClient(session).pipe(
        configured(routineConfig(fake.url, organizationId))
      );

      const response = yield* call("/v1/change-requests", start("  fix  "));

      expect(response.status).toBe(400);
      expect(fake.fired).toHaveLength(0);
    }).pipe(Effect.scoped)
  );
});
