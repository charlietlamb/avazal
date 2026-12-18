import { describe, expect, test } from "bun:test";
import {
  codexDecoder,
  fromCodexItem,
  fromCodexTurn,
} from "../src/codex/codex-agents-events";
import { RunStepId } from "../src/schema/harness-event";
import { parseSse } from "../src/schema/sse";

const fixture = await Bun.file(
  new URL("fixtures/codex-agents-stream.sse", import.meta.url)
).text();

const decodeAll = (text: string) => {
  const decode = codexDecoder();
  return text.split("\n\n").flatMap((block) => {
    const frame = parseSse(block);
    return frame === null ? [] : decode(frame);
  });
};

const frame = (event: Record<string, unknown>) =>
  decodeAll(`data: ${JSON.stringify(event)}`);

describe("codexDecoder", () => {
  test("maps the documented Agents API stream", () => {
    const framed = decodeAll(fixture);
    expect(framed.map(({ event, key }) => ({ event, key }))).toEqual([
      { event: { _tag: "StateChanged", state: "working" }, key: null },
      { event: { _tag: "StateChanged", state: "working" }, key: null },
      {
        event: {
          _tag: "StepStarted",
          stepId: RunStepId.make("cmd_1"),
          kind: "run",
          title: "ls -la",
        },
        key: "s:cmd_1",
      },
      {
        event: {
          _tag: "StepStarted",
          stepId: RunStepId.make("cmd_1"),
          kind: "run",
          title: "ls -la",
        },
        key: "s:cmd_1",
      },
      {
        event: {
          _tag: "StepOutput",
          stepId: RunStepId.make("cmd_1"),
          chunk: "README.md\n",
        },
        key: "o:cmd_1",
      },
      {
        event: {
          _tag: "StepFinished",
          stepId: RunStepId.make("cmd_1"),
          outcome: "ok",
        },
        key: "f:cmd_1",
      },
      {
        event: {
          _tag: "StepStarted",
          stepId: RunStepId.make("cmd_2"),
          kind: "run",
          title: "gh pr create --fill",
        },
        key: "s:cmd_2",
      },
      {
        event: {
          _tag: "StepOutput",
          stepId: RunStepId.make("cmd_2"),
          chunk: "https://github.com/example-fixture/sample-repo/pull/42\n",
        },
        key: "o:cmd_2",
      },
      {
        event: {
          _tag: "StepFinished",
          stepId: RunStepId.make("cmd_2"),
          outcome: "ok",
        },
        key: "f:cmd_2",
      },
      {
        event: {
          _tag: "PullRequest",
          url: "https://github.com/example-fixture/sample-repo/pull/42",
        },
        key: "pr:https://github.com/example-fixture/sample-repo/pull/42",
      },
      {
        event: {
          _tag: "StepStarted",
          stepId: RunStepId.make("cmd_3"),
          kind: "run",
          title: "bun test",
        },
        key: "s:cmd_3",
      },
      {
        event: {
          _tag: "StepOutput",
          stepId: RunStepId.make("cmd_3"),
          chunk: "1 fail",
        },
        key: "o:cmd_3",
      },
      {
        event: {
          _tag: "StepFinished",
          stepId: RunStepId.make("cmd_3"),
          outcome: "failed",
        },
        key: "f:cmd_3",
      },
      {
        event: { _tag: "TextDelta", partId: "msg_789", delta: "Opened " },
        key: "d:msg_789:0",
      },
      {
        event: { _tag: "TextDelta", partId: "msg_789", delta: "the PR." },
        key: "d:msg_789:7",
      },
      {
        event: {
          _tag: "TextDone",
          partId: "msg_789",
          text: "Opened the PR: https://github.com/example-fixture/sample-repo/pull/42",
        },
        key: "t:msg_789",
      },
      {
        event: {
          _tag: "PullRequest",
          url: "https://github.com/example-fixture/sample-repo/pull/42",
        },
        key: "pr:https://github.com/example-fixture/sample-repo/pull/42",
      },
      {
        event: { _tag: "StateChanged", state: "review" },
        key: "turn:turn_1:completed",
      },
    ]);
    expect(framed.filter(({ end }) => end).length).toBe(1);
    expect(framed.at(-1)?.end).toBe(true);
  });

  test("a failed or cancelled root turn ends the stream", () => {
    expect(
      frame({
        type: "agent.session.turn.failed",
        turn: {
          id: "turn_2",
          status: "failed",
          subagent_id: null,
          error: { code: "sandbox_error", message: "The sandbox crashed" },
        },
      })
    ).toEqual([
      {
        event: {
          _tag: "StateChanged",
          state: "failed",
          detail: "The sandbox crashed",
        },
        key: "turn:turn_2:failed",
        cursor: expect.anything(),
        end: true,
      },
    ]);
    expect(
      fromCodexTurn({ id: "turn_3", status: "cancelled", subagent_id: null })
    ).toMatchObject([
      { event: { _tag: "StateChanged", state: "review" }, end: true },
    ]);
  });

  test("session failures, budgets and actions end the stream", () => {
    expect(
      frame({
        type: "error",
        error: {
          type: "server_error",
          code: null,
          message: "Boom",
          param: null,
        },
      })
    ).toMatchObject([
      {
        event: { _tag: "StateChanged", state: "failed", detail: "Boom" },
        end: true,
      },
    ]);
    expect(frame({ type: "agent.session.budget_reached" })).toMatchObject([
      { event: { state: "needs_input", detail: "Budget reached" }, end: true },
    ]);
    expect(frame({ type: "agent.session.requires_action" })).toMatchObject([
      { event: { state: "needs_input" }, end: true },
    ]);
  });

  test("saved items replay with the same keys as live events", () => {
    expect(
      fromCodexItem({
        id: "msg_1",
        type: "message",
        role: "assistant",
        status: "completed",
        content: [{ type: "output_text", text: "done" }],
      }).map(({ key }) => key)
    ).toEqual(["t:msg_1"]);
    expect(
      fromCodexItem({
        id: "msg_u",
        type: "message",
        role: "user",
        status: "completed",
        content: [{ type: "input_text", text: "hi" }],
      })
    ).toEqual([]);
    expect(
      fromCodexItem({
        id: "mcp_1",
        type: "mcp_call",
        name: "search",
        server_label: "docs",
        status: "failed",
      }).map(({ event }) => event)
    ).toEqual([
      {
        _tag: "StepStarted",
        stepId: RunStepId.make("mcp_1"),
        kind: "search",
        title: "docs.search",
      },
      {
        _tag: "StepFinished",
        stepId: RunStepId.make("mcp_1"),
        outcome: "failed",
      },
    ]);
  });
});
