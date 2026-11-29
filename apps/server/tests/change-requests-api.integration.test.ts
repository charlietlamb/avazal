import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { ConfigProvider, Effect, Option } from "effect";
import { apiClient, apiWithoutWorker } from "./api-client";
import { withhold } from "./test-billing";
import { authSession, signUpAndOpen } from "./worker/worker-harness";

const PROJECT_ID = "proj_change_requests";
const HOPLITE_KEY = "hop_svc_test";
const THREAD_URL = "https://app.hoplite.sh/threads/thr_test";
const PROMPT = "Add a Copy link item to the message hover menu";
const CHANGE_REQUEST_ID = /^creq_/;

interface CreatedThread {
  readonly authorization: string | null;
  readonly body: {
    readonly autoMerge: boolean;
    readonly metadata: Readonly<Record<string, string>>;
    readonly projectId: string;
    readonly prompt: string;
    readonly title: string;
  };
  readonly idempotencyKey: string | null;
  readonly path: string;
}

const hopliteFake = (reply: () => Response) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const created: CreatedThread[] = [];
      const server = Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        fetch: async (request) => {
          created.push({
            path: new URL(request.url).pathname,
            authorization: request.headers.get("authorization"),
            idempotencyKey: request.headers.get("idempotency-key"),
            body: (await request.json()) as CreatedThread["body"],
          });
          return reply();
        },
      });
      return { server, created, url: `http://127.0.0.1:${server.port}` };
    }),
    ({ server }) => Effect.promise(() => server.stop(true))
  );

const started = () =>
  Response.json({ ok: true, thread: { id: "thr_test" } }, { status: 201 });

const member = (slug: string, entitled: boolean) =>
  Effect.gen(function* () {
    const session = yield* authSession;
    const email = `${slug}@${slug}.test`;
    const opened = yield* signUpAndOpen(session, email);
    const organizationId = Option.match(opened, {
      onNone: () => "",
      onSome: (found) => found.organizationId,
    });
    if (!entitled) {
      yield* withhold(organizationId, "change_requests");
    }
    return { session, email };
  });

const configured = (entries: Readonly<Record<string, string>>) =>
  Effect.withConfigProvider(
    ConfigProvider.fromMap(new Map(Object.entries(entries))).pipe(
      ConfigProvider.orElse(() => ConfigProvider.fromEnv())
    )
  );

const hopliteConfig = (apiUrl: string) => ({
  HOPLITE_API_URL: apiUrl,
  HOPLITE_CHANGE_REQUESTS_KEY: HOPLITE_KEY,
  HOPLITE_CHANGE_REQUESTS_PROJECT_ID: PROJECT_ID,
});

const start = (prompt: string) => ({
  method: "POST",
  body: JSON.stringify({ prompt }),
});

it.live(apiWithoutWorker(), 60_000)("change requests api", (it) => {
  it.effect("opens one Hoplite thread that cannot auto-merge", () =>
    Effect.gen(function* () {
      const fake = yield* hopliteFake(started);
      const { session, email } = yield* member("maya", true);
      const call = yield* apiClient(session).pipe(
        configured(hopliteConfig(fake.url))
      );

      const access = yield* call("/v1/change-requests/access");
      const response = yield* call("/v1/change-requests", start(PROMPT));

      expect(access).toEqual({ status: 200, body: { available: true } });
      expect(response.status).toBe(201);
      expect(response.body.sessionUrl).toBe(THREAD_URL);
      expect(response.body.id).toMatch(CHANGE_REQUEST_ID);
      expect(fake.created).toHaveLength(1);
      const [thread] = fake.created;
      expect(thread).toMatchObject({
        path: "/api/threads",
        authorization: `Bearer ${HOPLITE_KEY}`,
        idempotencyKey: response.body.id,
        body: {
          projectId: PROJECT_ID,
          title: PROMPT,
          autoMerge: false,
          metadata: { changeRequestId: response.body.id },
        },
      });
      expect(thread?.body.prompt).toEndWith(
        [
          `Change request: ${response.body.id}`,
          `Requested by: Owner <${email}>`,
          "",
          "<change-request>",
          PROMPT,
          "</change-request>",
        ].join("\n")
      );
    }).pipe(Effect.scoped)
  );

  it.effect(
    "is hidden from workspaces without the change_requests entitlement",
    () =>
      Effect.gen(function* () {
        const fake = yield* hopliteFake(started);
        const { session } = yield* member("stranger", false);
        const call = yield* apiClient(session).pipe(
          configured(hopliteConfig(fake.url))
        );

        expect(yield* call("/v1/change-requests/access")).toEqual({
          status: 200,
          body: { available: false },
        });
        expect((yield* call("/v1/change-requests", start(PROMPT))).status).toBe(
          404
        );
        expect(fake.created).toHaveLength(0);
      }).pipe(Effect.scoped)
  );

  it.effect("is unavailable until Hoplite is configured", () =>
    Effect.gen(function* () {
      const { session } = yield* member("unset", true);
      const call = yield* apiClient(session).pipe(
        configured({ HOPLITE_CHANGE_REQUESTS_KEY: "" })
      );

      expect(yield* call("/v1/change-requests/access")).toEqual({
        status: 200,
        body: { available: false },
      });
    }).pipe(Effect.scoped)
  );

  it.effect("passes Hoplite's rate limit back without retrying", () =>
    Effect.gen(function* () {
      const fake = yield* hopliteFake(
        () =>
          new Response(JSON.stringify({ type: "error" }), {
            status: 429,
            headers: { "retry-after": "120" },
          })
      );
      const { session } = yield* member("busy", true);
      const call = yield* apiClient(session).pipe(
        configured(hopliteConfig(fake.url))
      );

      const response = yield* call("/v1/change-requests", start(PROMPT));

      expect(response.status).toBe(429);
      expect(response.body.retryAfterSeconds).toBe(120);
      expect(fake.created).toHaveLength(1);
    }).pipe(Effect.scoped)
  );

  it.effect("reports a failing Hoplite call without retrying", () =>
    Effect.gen(function* () {
      const fake = yield* hopliteFake(
        () => new Response("{}", { status: 500 })
      );
      const { session } = yield* member("broken", true);
      const call = yield* apiClient(session).pipe(
        configured(hopliteConfig(fake.url))
      );

      const response = yield* call("/v1/change-requests", start(PROMPT));

      expect(response.status).toBe(503);
      expect(fake.created).toHaveLength(1);
    }).pipe(Effect.scoped)
  );

  it.effect("rejects requests that are too short", () =>
    Effect.gen(function* () {
      const fake = yield* hopliteFake(started);
      const { session } = yield* member("terse", true);
      const call = yield* apiClient(session).pipe(
        configured(hopliteConfig(fake.url))
      );

      const response = yield* call("/v1/change-requests", start("  fix  "));

      expect(response.status).toBe(400);
      expect(fake.created).toHaveLength(0);
    }).pipe(Effect.scoped)
  );
});
