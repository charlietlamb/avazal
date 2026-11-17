import { describe, expect, test } from "bun:test";
import { claudeEvents } from "./claude-events";
import { codexEvents } from "./codex-events";

describe("CLI events", () => {
  test("ignores empty, malformed and unknown lines", () => {
    for (const input of [
      null,
      {},
      [],
      { type: "future.event" },
      { type: "assistant", message: "invalid" },
    ]) {
      expect(claudeEvents(input)).toEqual([]);
      expect(codexEvents(input)).toEqual([]);
    }
  });
  test("Claude assistant text and tool lifecycle", () => {
    expect(
      claudeEvents({
        type: "assistant",
        message: {
          id: "msg_1",
          content: [
            { type: "text", text: "Hello" },
            { type: "tool_use", id: "tool_1", name: "Read" },
          ],
        },
      })
    ).toEqual([
      { _tag: "TextDone", partId: "msg_1:0", text: "Hello" },
      { _tag: "StepStarted", stepId: "tool_1", kind: "tool", title: "Read" },
    ]);
    expect(
      claudeEvents({
        type: "user",
        message: {
          content: [
            { type: "tool_result", tool_use_id: "tool_1", is_error: true },
          ],
        },
      })
    ).toEqual([{ _tag: "StepFinished", stepId: "tool_1", outcome: "failed" }]);
  });
  test("Claude success and failure results", () => {
    expect(
      claudeEvents({ type: "result", result: "Finished", is_error: false })
    ).toEqual([{ _tag: "StateChanged", state: "done", detail: "Finished" }]);
    expect(
      claudeEvents({ type: "result", result: "No access", is_error: true })
    ).toEqual([{ _tag: "StateChanged", state: "failed", detail: "No access" }]);
  });
  test("Codex messages, tools and outcomes", () => {
    expect(
      codexEvents({
        type: "item.completed",
        item: { id: "a", type: "agent_message", text: "Done" },
      })
    ).toEqual([{ _tag: "TextDone", partId: "a", text: "Done" }]);
    expect(
      codexEvents({
        type: "item.started",
        item: { id: "s", type: "command_execution", command: "ls" },
      })
    ).toEqual([{ _tag: "StepStarted", stepId: "s", kind: "run", title: "ls" }]);
    expect(
      codexEvents({
        type: "item.completed",
        item: {
          id: "s",
          type: "command_execution",
          command: "ls",
          aggregated_output: "README",
          status: "failed",
        },
      })
    ).toEqual([
      { _tag: "StepStarted", stepId: "s", kind: "run", title: "ls" },
      { _tag: "StepOutput", stepId: "s", chunk: "README" },
      { _tag: "StepFinished", stepId: "s", outcome: "failed" },
    ]);
    expect(codexEvents({ type: "turn.completed" })).toEqual([
      { _tag: "StateChanged", state: "done" },
    ]);
    expect(
      codexEvents({ type: "turn.failed", error: { message: "No token" } })
    ).toEqual([{ _tag: "StateChanged", state: "failed", detail: "No token" }]);
  });
});
