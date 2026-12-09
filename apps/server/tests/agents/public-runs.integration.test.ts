import { expect } from "bun:test";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { Tracking } from "@avazal/ambient/services/assistant/tracking";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { OrganizationId } from "@avazal/schema/principal";
import {
  operationPath,
  RUN_STATUS_PATH,
} from "@avazal/schema/public/endpoints";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { makeFetch } from "../../src/app";
import { type ApiCall, teammateOf } from "../api-client";
import {
  ChatApiHarness,
  conversationNamed,
  signedIn,
  signedInWithBoard,
} from "../chat/chat-read-harness";
import { withhold } from "../test-billing";
import { API_ORIGIN } from "../worker/worker-harness";

const createKey = (call: ApiCall, scope = "automations:write") =>
  Effect.map(
    call("/v1/agents/keys", {
      method: "POST",
      body: JSON.stringify({ name: "Run polling", scopes: [scope] }),
    }),
    (result) => {
      expect(result.status).toBe(201);
      return result.body.secret as string;
    }
  );

it.live(ChatApiHarness, 90_000)("public run polling", (it) => {
  it.effect(
    "opts in without changing create and polls only as the requester",
    () =>
      Effect.gen(function* () {
        const board = yield* signedInWithBoard("public-run-status");
        const teammate = yield* teammateOf(
          { organizationId: OrganizationId.make(board.owner.organizationId) },
          "run-poll-teammate@avazal.test"
        );
        const other = yield* signedIn("public-run-other");
        const ownerKey = yield* createKey(board.call);
        const readKey = yield* createKey(board.call, "automations:read");
        const teammateKey = yield* createKey(teammate);
        const otherKey = yield* createKey(other.call);
        const runId = AgentRunId.make("arun_public_status");
        const store = yield* RunStore;
        const run = {
          id: runId,
          organizationId: board.owner.organizationId,
          requesterUserId: board.owner.userId,
          connectionId: null,
          access: "mirror" as const,
          harness: "claude",
          title: "Internal title",
          target: null,
          state: "working",
          externalId: null,
          externalUrl: null,
          source: { _tag: "Direct" as const },
          bound: false,
          cursor: null,
        };
        yield* store.create(run);
        const tracking = yield* Tracking;
        const fetch = yield* makeFetch.pipe(
          Effect.provideService(Tracking, {
            ...tracking,
            startRun: (_member, ref) =>
              Effect.succeed({ ref, stage: "claimed", working: true, runId }),
          })
        );
        const general = yield* conversationNamed(
          board.call,
          board.workspaceId,
          "general"
        );
        const create = (prefer?: string) =>
          Effect.promise(() =>
            fetch(
              new Request(`${API_ORIGIN}${operationPath("runs.create")}`, {
                method: "POST",
                headers: {
                  "content-type": "application/json",
                  "x-api-key": ownerKey,
                  ...(prefer === undefined ? {} : { prefer }),
                },
                body: JSON.stringify({
                  ask: `${general}@1700000000.000100`,
                  agent: "avazal",
                }),
              })
            )
          );
        const legacy = yield* create();
        expect(legacy.status).toBe(200);
        expect(legacy.headers.get("location")).toBeNull();
        const legacyBody: unknown = yield* Effect.promise(() => legacy.json());
        expect(legacyBody).toMatchObject({ runId, working: true });
        const notRequested = yield* create('example="a, respond-async, b"');
        expect(notRequested.status).toBe(200);

        const accepted = yield* create("wait=5, respond-async");
        expect(accepted.status).toBe(202);
        expect(accepted.headers.get("preference-applied")).toBe(
          "respond-async"
        );
        expect(yield* Effect.promise(() => accepted.json())).toEqual(
          legacyBody
        );
        const location = accepted.headers.get("location");
        expect(location).toBe(`${RUN_STATUS_PATH}?runId=${runId}`);

        const poll = (key?: string, path = location ?? "") =>
          Effect.promise(async () => {
            const response = await fetch(
              new Request(new URL(path, API_ORIGIN), {
                headers: key === undefined ? {} : { "x-api-key": key },
              })
            );
            expect(response.headers.get("cache-control")).toBe("no-store");
            return { status: response.status, body: await response.json() };
          });

        expect(yield* poll(ownerKey)).toEqual({
          status: 200,
          body: {
            runId,
            state: "working",
            terminal: false,
            updatedAt: expect.any(String),
          },
        });
        yield* store.append(run, [
          { event: { _tag: "StateChanged", state: "done" }, key: null },
        ]);
        expect(yield* poll(ownerKey)).toEqual({
          status: 200,
          body: {
            runId,
            state: "done",
            terminal: true,
            updatedAt: expect.any(String),
          },
        });
        expect((yield* poll()).status).toBe(401);
        expect(yield* poll(readKey)).toMatchObject({
          status: 403,
          body: { code: "ScopeRequired", scope: "automations:write" },
        });
        const missing = yield* poll(
          ownerKey,
          `${RUN_STATUS_PATH}?runId=arun_missing`
        );
        expect(missing).toMatchObject({
          status: 404,
          body: { code: "RunNotFound" },
        });
        expect(yield* poll(teammateKey)).toEqual(missing);
        expect(yield* poll(otherKey)).toEqual(missing);
        expect(
          (yield* poll(ownerKey, `${RUN_STATUS_PATH}?runId=invalid`)).status
        ).toBe(400);

        yield* withhold(board.owner.organizationId, "assistant");
        expect(yield* poll(ownerKey)).toMatchObject({
          status: 403,
          body: { code: "FeatureOff" },
        });
      }).pipe(Effect.scoped)
  );
});
