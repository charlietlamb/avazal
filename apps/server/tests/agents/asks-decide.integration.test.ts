import { expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { Asks } from "@avazal/agents/services/asks";
import { Membership, MembershipLive } from "@avazal/auth/membership/membership";
import { Database } from "@avazal/db/client";
import { agentAsk } from "@avazal/db/schema";
import { foldAll } from "@avazal/schema/agents/runs/fold";
import { AgentRunId, type AskId } from "@avazal/schema/agents/runs/ids";
import { emptyTranscript } from "@avazal/schema/agents/runs/transcript";
import { AssistantIntent } from "@avazal/schema/assistant/intent";
import { ExternalId } from "@avazal/schema/chat/ids";
import { type Member, OrganizationId, UserId } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { HttpServerResponse } from "@effect/platform";
import { eq } from "drizzle-orm";
import { Effect, Either, Schema } from "effect";
import { makePersonCalls } from "../../src/public/public-api";
import { ChatApiHarness } from "../chat/chat-read-harness";
import { signUpAsOwner } from "../worker/worker-harness";

const CONVERSATION = "chcv_support";
const THREAD_ROOT = "1764339360.000900";

const send = {
  tool: "messages_create",
  input: {
    conversation: CONVERSATION,
    thread: `${CONVERSATION}@${THREAD_ROOT}`,
    text: "Hi Lena, the CSV export fix is merged.",
  },
};

const fixture = JSON.parse(
  readFileSync(
    join(
      import.meta.dir,
      "../../../../packages/slack/fixtures/blocks/dm-run-needs-you.json"
    ),
    "utf8"
  )
) as {
  readonly blocks: readonly {
    readonly elements?: readonly { action_id?: string; value?: string }[];
  }[];
};

const buttonAction = (actionId: string, askId: AskId) => {
  const value = fixture.blocks
    .flatMap((block) => block.elements ?? [])
    .find((element) => element.action_id === actionId)?.value;
  const intent = Schema.decodeUnknownSync(Schema.parseJson(AssistantIntent))(
    value
  );
  if (intent._tag !== "Call") {
    throw new Error(`${actionId} is not a Call`);
  }
  const { input } = intent.action;
  return {
    ...intent.action,
    input: "id" in input ? { ...input, id: askId } : input,
  };
};

const stateOf = (member: Member, runId: AgentRunId) =>
  Effect.flatMap(RunStore, (store) =>
    Effect.map(store.events(member.organizationId, runId, 0), (events) =>
      foldAll(emptyTranscript, events)
    )
  );

const askedRun = (slug: string) =>
  Effect.gen(function* () {
    const { owner } = yield* signUpAsOwner(slug);
    const member = yield* Effect.flatMap(Membership, (membership) =>
      membership.lookup(
        UserId.make(owner.userId),
        OrganizationId.make(owner.organizationId)
      )
    ).pipe(Effect.flatten, Effect.orDie, Effect.provide(MembershipLive));
    const store = yield* RunStore;
    const runId = AgentRunId.make(`arun_${slug}`);
    yield* store.create({
      id: runId,
      organizationId: owner.organizationId,
      requesterUserId: owner.userId,
      connectionId: null,
      access: "key",
      harness: "claude",
      title: "CSV export drops rows",
      target: null,
      state: "working",
      externalId: null,
      externalUrl: null,
      source: {
        _tag: "ChatThread",
        conversationId: CONVERSATION as never,
        threadRootId: ExternalId.make(THREAD_ROOT),
        label: "#support",
      },
      bound: false,
      cursor: null,
    });
    const asks = yield* Asks;
    const run = { id: runId, organizationId: owner.organizationId };
    const askId = yield* asks.create(run, {
      question: "reply to Lena Fischer",
      action: send,
    });
    const calls = yield* makePersonCalls(
      Effect.succeed(HttpServerResponse.text("dashboard down", { status: 503 }))
    );
    return { asks, askId, calls, member, runId };
  });

const failedStatus = (result: Either.Either<unknown, unknown>) =>
  Either.isLeft(result)
    ? (result.left as { readonly status?: number }).status
    : undefined;

it.live(ChatApiHarness, 120_000)("runs_answer from Slack", (it) => {
  it.effect(
    "BD-013 RX-11 Approve decides the ask once: Answered, back to working, the agent's own send unlocks once, and a later approval is refused",
    () =>
      Effect.gen(function* () {
        const { asks, askId, calls, member, runId } =
          yield* askedRun("ask-approve");
        expect((yield* stateOf(member, runId)).state).toBe("needs_input");

        yield* calls.call(member, buttonAction("Call:approve", askId));

        const transcript = yield* stateOf(member, runId);
        expect(transcript.state).toBe("working");
        const again = yield* Effect.either(
          asks.decide(member, askId, { decision: "approved" })
        );
        expect(Either.isLeft(again) && again.left._tag).toBe("QuestionClosed");
        expect(yield* asks.unlocks(runId, send)).toBe(true);
        expect(yield* asks.unlocks(runId, send)).toBe(false);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "BD-013 Approve on an expired ask is refused and unlocks nothing",
    () =>
      Effect.gen(function* () {
        const { asks, askId, calls, member, runId } =
          yield* askedRun("ask-expired");
        const db = yield* Database;
        yield* Effect.promise(() =>
          db
            .update(agentAsk)
            .set({ expiresAt: new Date(0) })
            .where(eq(agentAsk.id, askId))
        );

        const result = yield* Effect.either(
          calls.call(member, buttonAction("Call:approve", askId))
        );

        expect(failedStatus(result)).toBe(410);
        expect((yield* stateOf(member, runId)).state).toBe("needs_input");
        expect(yield* asks.unlocks(runId, send)).toBe(false);
      }).pipe(Effect.scoped)
  );

  it.effect("Deny dismisses the ask and unlocks nothing", () =>
    Effect.gen(function* () {
      const { asks, askId, calls, member, runId } = yield* askedRun("ask-deny");

      yield* calls.call(member, buttonAction("Call:deny", askId));

      expect((yield* stateOf(member, runId)).state).toBe("working");
      expect(yield* asks.unlocks(runId, send)).toBe(false);
    }).pipe(Effect.scoped)
  );

  it.effect("an agent can't answer its own ask", () =>
    Effect.gen(function* () {
      const { asks, askId, calls, member, runId } =
        yield* askedRun("ask-agent");
      const agent: Member = {
        ...member,
        agent: {
          agentId: "agt_self" as never,
          credential: "api_key",
          name: "Claude",
          scopes: [],
        },
      };

      const result = yield* Effect.either(
        calls.call(agent, buttonAction("Call:approve", askId))
      );

      expect(failedStatus(result)).toBe(403);
      expect((yield* stateOf(member, runId)).state).toBe("needs_input");
      expect(yield* asks.unlocks(runId, send)).toBe(false);
    }).pipe(Effect.scoped)
  );
});
