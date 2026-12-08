import { expect } from "bun:test";
import { RunStore } from "@avazal/agents/repositories/run-store";
import type { Appended } from "@avazal/agents/repositories/run-store-shape";
import { RunStepId } from "@avazal/harnesses/schema/harness-event";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { apiClient } from "../api-client";
import { ChatApiHarness } from "../chat/chat-read-harness";
import { authSession, signUpAsOwner } from "../worker/worker-harness";
import { leaks, resolve } from "./shared-pages-harness";

const TITLE = "Fix the CSV export";
const PROMPT = "Exports drop the last row, please fix it";
const ANSWER = "Merged the off-by-one fix.\n\nAdded a regression test.";

const anonymous = Effect.flatMap(authSession, apiClient);

const events: readonly Appended[] = [
  {
    event: {
      _tag: "UserMessage",
      messageId: "m1",
      text: PROMPT,
      by: "owner",
      via: "avazal",
    },
    key: "m1",
  },
  {
    event: {
      _tag: "StepStarted",
      stepId: RunStepId.make("s1"),
      kind: "read",
      title: "export.ts",
    },
    key: "s1",
  },
  {
    event: {
      _tag: "StepFinished",
      stepId: RunStepId.make("s1"),
      outcome: "ok",
      summary: "found the slice bound",
    },
    key: "s1-done",
  },
  { event: { _tag: "TextDone", partId: "t1", text: ANSWER }, key: "t1" },
  {
    event: {
      _tag: "Reported",
      summary: "Fixed",
      status: "done",
      outcomes: [],
      source: "agent",
    },
    key: "r1",
  },
  { event: { _tag: "StateChanged", state: "done" }, key: "done" },
];

const sharedRun = (slug: string) =>
  Effect.gen(function* () {
    const { session, owner } = yield* signUpAsOwner(slug);
    const store = yield* RunStore;
    const id = AgentRunId.make(`arun_${slug}`);
    yield* store.create({
      id,
      organizationId: owner.organizationId,
      requesterUserId: owner.userId,
      connectionId: null,
      access: "key",
      harness: "claude",
      title: TITLE,
      target: null,
      state: "working",
      externalId: null,
      externalUrl: null,
      source: { _tag: "Direct" },
      bound: false,
      cursor: null,
    });
    yield* store.append({ id, organizationId: owner.organizationId }, events);
    return { id, call: yield* apiClient(session) };
  });

const SECRETS = [TITLE, PROMPT, "regression test", "export.ts", "Fixed"];

it.live(ChatApiHarness, 120_000)("shared run pages", (it) => {
  it.effect(
    "SP-01 a signed-out visitor gets the run sign-in card and never the title, prompt, steps or answer",
    () =>
      Effect.gen(function* () {
        const { id } = yield* sharedRun("sr01");

        const page = yield* resolve(yield* anonymous, id);

        expect(page.status).toBe(200);
        expect(page.body).toMatchObject({ state: "sign_in", kind: "run" });
        expect(typeof page.body.workspaceName).toBe("string");
        expect(leaks(page.body, ...SECRETS)).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-05 a signed-in user of another organization gets the request card and nothing of the run",
    () =>
      Effect.gen(function* () {
        const { id } = yield* sharedRun("sr05");
        const outsider = yield* sharedRun("sr05-outsider");

        const page = yield* resolve(outsider.call, id);

        expect(page.status).toBe(200);
        expect(page.body).toMatchObject({ state: "request", kind: "run" });
        expect(leaks(page.body, ...SECRETS)).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a member of the run's organization reads the run page: prompt, steps, the agent's last message as the answer, who ran it and when it ended",
    () =>
      Effect.gen(function* () {
        const { id, call } = yield* sharedRun("sr-member");

        const page = yield* resolve(call, id);

        expect(page.status).toBe(200);
        expect(page.body).toMatchObject({
          _tag: "Run",
          viewer: { _tag: "Member" },
          id,
          title: TITLE,
          agentName: "Claude Code",
          state: "done",
          prompt: PROMPT,
          steps: [{ label: "Read export.ts", detail: "found the slice bound" }],
          answer: ["Merged the off-by-one fix.", "Added a regression test."],
        });
        expect(typeof page.body.runBy).toBe("string");
        expect(Number.isNaN(Date.parse(page.body.startedAt))).toBe(false);
        expect(Number.isNaN(Date.parse(page.body.endedAt))).toBe(false);
      }).pipe(Effect.scoped)
  );

  it.effect("SP-08 an unknown or malformed run id is gone", () =>
    Effect.gen(function* () {
      const { call } = yield* sharedRun("sr08");

      const unknown = yield* resolve(call, "arun_nope");
      const bare = yield* resolve(call, "arun_");

      expect(unknown.body).toEqual({ state: "gone" });
      expect(bare.status).toBe(200);
    }).pipe(Effect.scoped)
  );
});
