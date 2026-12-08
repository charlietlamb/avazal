import { expect, spyOn, test } from "bun:test";
import { RunQuestionId } from "@avazal/harnesses/schema/harness-event";
import type { RunEvent } from "@avazal/schema/agents/runs/events";
import { RUNS_PATH, RunSnapshot } from "@avazal/schema/agents/runs/runs-api";
import { QueryClientProvider } from "@tanstack/react-query";
import { Schema } from "effect";
import { act } from "react";
import { runQuery } from "@/agents/agents-queries";
import { detailOf } from "@/agents/run-detail";
import { useFollowUp, useRunActions } from "@/agents/use-run-actions";
import { applyEnvelope, useRunTranscript } from "@/agents/use-run-transcript";
import { INVITE_RUN } from "@/components/dev/agents/agent-fixtures";
import { makeQueryClient } from "@/lib/network/make-query-client";
import { renderHook, withDom } from "@/testing/render-hook";

const { view: run, events } = INVITE_RUN;
const runId = run.id;
const { queryKey } = runQuery(runId);
const path = `${RUNS_PATH}/${runId}`;
const text = "Yes, lowercase both sides";
const encode = Schema.encodeSync(RunSnapshot);

const envelope = (event: RunEvent, seq = run.lastSeq + 1) => ({
  at: new Date(run.updatedAt.getTime() + seq),
  event,
  runId,
  seq,
});

const message = envelope({
  _tag: "UserMessage",
  by: "Maya",
  delivery: "queue",
  messageId: "follow-up",
  text,
  via: "avazal",
});

const answer = envelope({
  _tag: "Answered",
  answer: text,
  by: "Maya",
  questionId: RunQuestionId.make("q1"),
});

const snapshot = (next = events) => ({
  run: { ...run, lastSeq: next.at(-1)?.seq ?? 0 },
  events: next,
});

const snapshotResponse = (next?: typeof events) =>
  Response.json(encode(snapshot(next)));

const mockFetch = (
  respond: (...args: Parameters<typeof fetch>) => Promise<Response>
) =>
  spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(respond, { preconnect: globalThis.fetch.preconnect })
  );

const setup = async () => {
  const client = makeQueryClient({
    connectivity: {
      failed: () => undefined,
      status: () => "online",
      subscribe: () => () => undefined,
    },
    rules: [],
    toasts: { appError: () => undefined, present: () => undefined },
  });
  client.setQueryDefaults(queryKey, {
    refetchOnMount: false,
    retry: false,
  });
  client.setQueryData(queryKey, detailOf(snapshot()));
  const hook = await renderHook(
    () => ({
      actions: useRunActions(runId),
      steer: useFollowUp(),
      detail: useRunTranscript(runId, false).data,
    }),
    (children) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
  );
  return { client, hook };
};

for (const action of ["answer", "send", "steer"] as const) {
  test(`${action} refreshes the mounted transcript without run events`, () =>
    withDom(async () => {
      const { client, hook } = await setup();
      const isAnswer = action === "answer";
      const writePath = `${path}/${isAnswer ? "answers" : "messages"}`;
      const recorded = isAnswer ? answer : message;
      let persisted = false;
      const fetch = mockFetch((input, init) => {
        if (input === writePath && init?.method === "POST") {
          persisted = true;
          return Promise.resolve(new Response(null, { status: 204 }));
        }
        if (input === path && persisted) {
          return Promise.resolve(snapshotResponse([...events, recorded]));
        }
        throw new Error(`Unexpected request: ${String(input)}`);
      });

      try {
        await act(async () => {
          const { actions, steer } = hook.current();
          if (action === "answer") {
            await actions.answer("q1", text);
          } else if (action === "send") {
            await actions.send(text, "queue");
          } else {
            await steer(runId, { text, delivery: "queue" });
          }
        });

        expect(fetch.mock.calls.map(([input]) => input)).toEqual([
          writePath,
          path,
        ]);
        expect(hook.current().detail?.transcript.parts).toContainEqual(
          isAnswer
            ? expect.objectContaining({
                _tag: "Question",
                answer: expect.objectContaining({ text }),
                id: "q1",
              })
            : expect.objectContaining({ _tag: "User", id: "follow-up", text })
        );
      } finally {
        await hook.unmount();
        client.clear();
        fetch.mockRestore();
      }
    }));
}

test("an approval decision goes to the owner decision endpoint", () =>
  withDom(async () => {
    const { client, hook } = await setup();
    const writePath = "/v1/agents/asks/aask_fixture";
    const fetch = mockFetch((input, init) => {
      if (input === writePath && init?.method === "POST") {
        expect(init.body).toBe(JSON.stringify({ decision: "approved" }));
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      if (input === path) {
        return Promise.resolve(snapshotResponse());
      }
      throw new Error(`Unexpected request: ${String(input)}`);
    });
    try {
      await act(async () => {
        await hook
          .current()
          .actions.answer("aask_fixture", "Approve", "approved");
      });
      expect(fetch.mock.calls.map(([input]) => input)).toEqual([
        writePath,
        path,
      ]);
    } finally {
      await hook.unmount();
      client.clear();
      fetch.mockRestore();
    }
  }));

test("a late HTTP snapshot cannot roll back newer streamed events", () =>
  withDom(async () => {
    const { client, hook } = await setup();
    const pending = Promise.withResolvers<Response>();
    const started = Promise.withResolvers<void>();
    const fetch = mockFetch(() => {
      started.resolve();
      return pending.promise;
    });
    const streamed = envelope({
      _tag: "TextDone",
      partId: "live",
      text: "The newer streamed response",
    });
    try {
      await act(async () => {
        const refreshed = client.invalidateQueries({ queryKey });
        await started.promise;
        applyEnvelope(client, runId, streamed);
        pending.resolve(snapshotResponse());
        await refreshed;
      });

      expect(fetch).toHaveBeenCalledTimes(1);
      expect(hook.current().detail?.transcript.lastSeq).toBe(streamed.seq);
      expect(hook.current().detail?.transcript.parts.at(-1)).toMatchObject({
        text: "The newer streamed response",
      });
    } finally {
      await hook.unmount();
      client.clear();
      fetch.mockRestore();
    }
  }));
