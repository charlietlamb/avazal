import { describe, expect, test } from "bun:test";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { Database } from "@avazal/db/client";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { ExternalId, toConversationId } from "@avazal/schema/chat/ids";
import { RunGrant } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { assertProperty, propertyTimeout } from "@avazal/testing/property/runs";
import { sql } from "drizzle-orm";
import { Effect, FastCheck as fc, Option, Schema } from "effect";
import { grantFor } from "../../src/public/run-gate";
import { ChatApiHarness, signedIn } from "../chat/chat-read-harness";

const ROOT = ExternalId.make("1700000000.000100");
const CONVERSATION = toConversationId("chcv_legacy");
const RUNS = 300;

const isGrant = Schema.is(RunGrant);

const createRun = (
  owner: { readonly organizationId: string; readonly userId: string },
  id: `arun_${string}`
) =>
  Effect.gen(function* () {
    const store = yield* RunStore;
    yield* store.create({
      id: AgentRunId.make(id),
      organizationId: owner.organizationId,
      requesterUserId: owner.userId,
      connectionId: null,
      access: "key",
      harness: "claude",
      title: "Checkout fails",
      target: null,
      state: "working",
      externalId: null,
      externalUrl: null,
      source: {
        _tag: "ChatThread" as const,
        conversationId: CONVERSATION,
        threadRootId: ROOT,
        label: "#design",
      },
      bound: false,
      cursor: null,
    });
    return AgentRunId.make(id);
  });

const columns = (
  runId: string,
  values: {
    readonly preapproved: string | null;
    readonly places: string | null;
    readonly reads: string | null;
  }
) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.execute(
        sql`update agent_runs set
          preapproved = ${values.preapproved}::jsonb,
          places = ${values.places}::jsonb,
          reads = ${values.reads}::jsonb
          where id = ${runId}`
      )
    )
  );

const grantOf = (organizationId: string, runId: AgentRunId) =>
  Effect.gen(function* () {
    const store = yield* RunStore;
    const [row] = yield* store.rowsOf(organizationId, [runId]);
    return grantFor(Option.getOrThrow(Option.fromNullable(row)));
  });

const approved = {
  preapproved: JSON.stringify(["messages_create"]),
  places: JSON.stringify([
    { conversationId: CONVERSATION, threadRootId: ROOT },
  ]),
  reads: JSON.stringify([CONVERSATION]),
};

const legacyShape = (
  grant: RunGrant,
  organizationId: string,
  runId: AgentRunId
) => {
  const { tools, ...rest } = grant;
  expect(String(rest.organizationId)).toBe(organizationId);
  expect(rest.runId).toBe(runId);
  return { hasTools: tools.length > 0, ...rest };
};

const LEGACY_PLACE = { conversationId: CONVERSATION, threadRootId: ROOT };

it.live(ChatApiHarness, 120_000)("legacy run rows", (it) => {
  it.effect(
    "LG-08: a run row without the approval columns decodes to the grant it had before them, with no approval keys",
    () =>
      Effect.gen(function* () {
        const { owner } = yield* signedIn("legacy-null");
        const runId = yield* createRun(owner, "arun_legacy_null");

        yield* columns(runId, approved);
        const widened = yield* grantOf(owner.organizationId, runId);
        expect(widened).toMatchObject({
          preapproved: ["messages_create"],
          reads: [CONVERSATION],
        });

        yield* columns(runId, { preapproved: null, places: null, reads: null });
        const legacy = yield* grantOf(owner.organizationId, runId);
        expect(legacyShape(legacy, owner.organizationId, runId)).toEqual({
          hasTools: true,
          runId,
          organizationId: legacy.organizationId,
          place: LEGACY_PLACE,
        });
        expect(legacy).not.toHaveProperty("preapproved");
        expect(legacy).not.toHaveProperty("places");
        expect(legacy).not.toHaveProperty("reads");
        expect(isGrant(legacy)).toBe(true);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "LG-08: a row missing the preapproval or the places, or holding JSON nulls, grants nothing extra, while a stored approval with a NULL reads column keeps meaning reads anywhere",
    () =>
      Effect.gen(function* () {
        const { owner } = yield* signedIn("legacy-partial");
        const runId = yield* createRun(owner, "arun_legacy_partial");
        const rows = [
          { ...approved, places: null },
          { ...approved, preapproved: null },
          { preapproved: "null", places: "null", reads: "null" },
          { preapproved: "[]", places: "null", reads: "null" },
        ];
        for (const values of rows) {
          yield* columns(runId, values);
          const grant = yield* grantOf(owner.organizationId, runId);
          expect(legacyShape(grant, owner.organizationId, runId)).toEqual({
            hasTools: true,
            runId,
            organizationId: grant.organizationId,
            place: LEGACY_PLACE,
          });
        }
        yield* columns(runId, { ...approved, reads: null });
        expect(yield* grantOf(owner.organizationId, runId)).toMatchObject({
          preapproved: ["messages_create"],
          reads: null,
        });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "LG-08: malformed approval JSON is ignored, never thrown, never widened",
    () =>
      Effect.gen(function* () {
        const { owner } = yield* signedIn("legacy-garbage");
        const runId = yield* createRun(owner, "arun_legacy_garbage");
        const garbage = [
          JSON.stringify("messages_create"),
          JSON.stringify({}),
          JSON.stringify([1, 2]),
          JSON.stringify([["messages_create"]]),
          JSON.stringify(["messages_delete"]),
          JSON.stringify([{ conversationId: 7 }]),
        ];
        for (const value of garbage) {
          yield* columns(runId, {
            preapproved: value,
            places: value,
            reads: value,
          });
          const grant = yield* grantOf(owner.organizationId, runId);
          expect(legacyShape(grant, owner.organizationId, runId)).toEqual({
            hasTools: true,
            runId,
            organizationId: grant.organizationId,
            place: LEGACY_PLACE,
          });
        }
      }).pipe(Effect.scoped)
  );
});

const row = (value: unknown) => ({
  id: "arun_fuzz",
  organizationId: "org_fuzz",
  triggerId: null,
  source: { _tag: "Direct" as const },
  preapproved: value,
  places: value,
  reads: value,
});

describe("run grants from arbitrary approval columns", () => {
  test(
    "LG-08: whatever the columns hold, the grant is a valid grant and carries approvals only when all three are valid",
    () => {
      assertProperty(
        fc.property(
          fc.jsonValue(),
          fc.jsonValue(),
          fc.jsonValue(),
          (preapproved, places, reads) => {
            const grant = grantFor({
              ...row(null),
              preapproved,
              places,
              reads,
            });
            expect(isGrant(grant)).toBe(true);
            expect(
              "preapproved" in grant === "places" in grant &&
                "places" in grant === "reads" in grant
            ).toBe(true);
          }
        ),
        { runs: RUNS }
      );
    },
    propertyTimeout(2, RUNS)
  );
});
