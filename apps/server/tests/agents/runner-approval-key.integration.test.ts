import { expect } from "bun:test";
import { Auth } from "@avazal/auth";
import { RUN_HEADER } from "@avazal/schema/public/agent-authentication";
import {
  approvalPath,
  OPENAPI_PATH,
  operationPath,
} from "@avazal/schema/public/endpoints";
import { it } from "@avazal/testing/effect-test";
import { FetchHttpClient } from "@effect/platform";
import { Effect, Layer, Schema } from "effect";
import { makeFetch } from "../../src/app";
import { ChatApiHarness, signedInWithBoard } from "../chat/chat-read-harness";
import { API_ORIGIN } from "../worker/worker-harness";

const CREATE = approvalPath("create");
const STATUS = approvalPath("status");
const WITHDRAW = approvalPath("withdraw");
const KEY_ENV = "AVAZAL_APPROVAL_API_KEY";
const URL_ENV = "AVAZAL_APPROVAL_URL";

const hasLegacyOrganization = Schema.is(
  Schema.Struct({ organizationId: Schema.String })
);

const decodeLaunch = Schema.decodeUnknownSync(
  Schema.Struct({
    agent: Schema.Struct({ instructions: Schema.String }),
    environment: Schema.Struct({
      env: Schema.Record({ key: Schema.String, value: Schema.String }),
    }),
    input: Schema.Unknown,
  })
);

const captureCodexLaunch = () => {
  let launched: ReturnType<typeof decodeLaunch> | undefined;
  const fetcher: typeof globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      const url = new URL(request.url);
      if (
        url.origin === "https://api.openai.com" &&
        url.pathname === "/v1/agents/sessions"
      ) {
        if (request.method === "POST") {
          launched = decodeLaunch(await request.json());
          return Response.json({
            id: `sess_${request.headers.get("idempotency-key")}`,
          });
        }
        return Response.json({ data: [], has_more: false, last_id: null });
      }
      if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
        return new Response(null, { status: 502 });
      }
      return await fetch(request);
    },
    { preconnect: fetch.preconnect }
  );
  return { fetcher, launch: () => launched };
};

const vendor = captureCodexLaunch();
const Harness = ChatApiHarness.pipe(
  Layer.provide(Layer.succeed(FetchHttpClient.Fetch, vendor.fetcher))
);

it.live(Harness, 120_000)("hosted Codex approval credential", (it) => {
  it.effect("mints an approval-only credential for the launched run", () =>
    Effect.gen(function* () {
      const { call, owner } = yield* signedInWithBoard("runner-approval-key");
      const connect = yield* call("/v1/agents/connections", {
        method: "POST",
        body: JSON.stringify({
          _tag: "PasteKey",
          key: "sk-proj-fixture",
          shared: false,
        }),
      });
      expect(connect.status).toBe(201);
      const start = () =>
        call("/v1/agents/runs", {
          method: "POST",
          body: JSON.stringify({
            connectionId: connect.body.id,
            targetId: null,
            source: { _tag: "Direct" },
            bound: false,
            prompt: "Prepare the document draft.",
          }),
        });
      const started = yield* start();
      expect(started.status).toBe(201);
      const launch = vendor.launch();
      expect(launch).toBeDefined();
      const secret = launch?.environment.env[KEY_ENV];
      expect(Boolean(secret)).toBe(true);
      if (secret === undefined || launch === undefined) {
        return yield* Effect.dieMessage("Missing runner credential");
      }
      const auth = yield* Auth;
      const stored = yield* Effect.promise(() =>
        auth.api.verifyApiKey({ body: { key: secret } })
      );
      expect(stored.valid).toBe(true);
      expect(hasLegacyOrganization(stored.key?.metadata)).toBe(false);
      expect(launch.environment.env[URL_ENV]).toBe(API_ORIGIN);
      expect(launch.environment.env.AVAZAL_APPROVAL_OWNER_ID).toBe(
        owner.userId
      );
      expect(launch.agent.instructions).toContain(CREATE);
      expect(launch.agent.instructions).toContain(OPENAPI_PATH);
      expect(launch.agent.instructions.includes(secret)).toBe(false);
      expect(JSON.stringify(launch.input).includes(secret)).toBe(false);

      const fetchApp = yield* makeFetch;
      const rpc = (
        path: string,
        body: unknown,
        extra: Record<string, string> = {},
        key = secret
      ) =>
        Effect.promise(async () => {
          const response = await fetchApp(
            new Request(new URL(path, API_ORIGIN), {
              method: "POST",
              headers: {
                "content-type": "application/json",
                authorization: `Bearer ${key}`,
                ...extra,
              },
              body: JSON.stringify(body),
            })
          );
          return { status: response.status, body: await response.json() };
        });
      const payload = {
        question: "Publish this draft?",
        action: {
          tool: "documents_save",
          input: { title: "Draft", body: "Contents" },
        },
        approval: {
          requestId: "publish-draft",
          approver: owner.userId,
          blocker: true,
        },
      };
      const created = yield* rpc(CREATE, payload);
      expect(created.status).toBe(200);
      const askId = created.body.askId;
      expect(yield* rpc(STATUS, { id: askId })).toMatchObject({
        status: 200,
        body: { status: "pending" },
      });
      const other = yield* start();
      expect(other.status).toBe(201);
      expect(
        (yield* rpc(CREATE, payload, { [RUN_HEADER]: other.body.id })).status
      ).toBe(403);
      const otherKey = vendor.launch()?.environment.env[KEY_ENV];
      if (otherKey === undefined || otherKey === secret) {
        return yield* Effect.dieMessage(
          "Expected a fresh credential for the second run"
        );
      }
      expect((yield* rpc(STATUS, { id: askId }, {}, otherKey)).status).toBe(
        404
      );
      expect((yield* rpc(WITHDRAW, { id: askId }, {}, otherKey)).status).toBe(
        404
      );
      for (const [operation, body] of [
        ["runs.ask", { question: "Legacy question" }],
        ["runs.answer", { id: askId, decision: "approved" }],
        ["me.get", {}],
      ] as const) {
        expect((yield* rpc(operationPath(operation), body)).status).toBe(403);
      }
      const personal = yield* call("/v1/agents/keys", {
        method: "POST",
        body: JSON.stringify({ name: "Fixture", scopes: ["automations:read"] }),
      });
      expect(personal.status).toBe(201);
      expect(
        (yield* rpc(
          CREATE,
          payload,
          { [RUN_HEADER]: started.body.id },
          personal.body.secret
        )).status
      ).toBe(403);
      const freeText = yield* call(
        `/v1/agents/runs/${started.body.id}/answers`,
        {
          method: "POST",
          body: JSON.stringify({
            questionId: askId,
            answer: "Please proceed.",
          }),
        }
      );
      expect(freeText.status).toBe(409);
      expect(yield* rpc(STATUS, { id: askId })).toEqual({
        status: 200,
        body: { askId, status: "pending" },
      });
      const decision = yield* call(`/v1/agents/asks/${askId}`, {
        method: "POST",
        body: JSON.stringify({ decision: "approved" }),
      });
      expect(decision.status).toBe(204);
      for (const _retry of [0, 1]) {
        expect(yield* rpc(STATUS, { id: askId })).toMatchObject({
          status: 200,
          body: { status: "approved", answer: { decision: "approved" } },
        });
      }
      expect(yield* rpc(CREATE, payload)).toEqual({
        status: 200,
        body: { askId, status: "approved" },
      });
      const next = yield* rpc(CREATE, {
        ...payload,
        approval: { ...payload.approval, requestId: "second" },
      });
      expect(next.status).toBe(200);
      for (const _retry of [0, 1]) {
        expect((yield* rpc(WITHDRAW, { id: next.body.askId })).status).toBe(
          200
        );
      }
      expect(yield* rpc(STATUS, { id: next.body.askId })).toMatchObject({
        status: 200,
        body: { status: "withdrawn" },
      });
    }).pipe(Effect.scoped)
  );
});
