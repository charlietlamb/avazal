import { describe, expect, test } from "bun:test";
import { Option } from "effect";
import { cursorDecoder } from "../src/cursor/cursor-events";
import { HarnessError } from "../src/harness-error";
import { RunStepId } from "../src/schema/harness-event";
import { parseSse } from "../src/schema/sse";

const DOCUMENTED = `event: status
data: {"agentId":"bc-1","status":"RUNNING"}

id: 1713033000000-0
event: assistant
data: {"text":"I'll update "}

id: 1713033000001-0
event: assistant
data: {"text":"the README now."}

id: 1713033005000-0
event: tool_call
data: {"callId":"call-1","name":"read_file","status":"running","args":{"path":"README.md"}}

id: 1713033006000-0
event: tool_call
data: {"callId":"call-1","name":"read_file","status":"completed","args":{"path":"README.md"},"result":{"success":{"content":"# Project"}}}

id: 1713033007000-0
event: tool_call
data: {"callId":"call-2","name":"run_terminal_cmd","status":"completed","result":{"error":"exit 1"}}

event: heartbeat
data: {}

id: 1713033010000-0
event: status
data: {"agentId":"bc-1","status":"FINISHED"}

event: done
data: {}`;

const decodeAll = (text: string) => {
  const decode = cursorDecoder();
  return text.split("\n\n").flatMap((block) => {
    const frame = parseSse(block);
    if (frame === null) {
      return [];
    }
    const decoded = decode(frame);
    if (decoded instanceof HarnessError) {
      throw decoded;
    }
    return decoded;
  });
};

describe("cursorDecoder", () => {
  test("maps the documented agent stream", () => {
    const framed = decodeAll(DOCUMENTED);
    expect(framed.map(({ event }) => event)).toEqual([
      { _tag: "StateChanged", state: "working" },
      { _tag: "TextDelta", partId: "a:1713033000000-0", delta: "I'll update " },
      {
        _tag: "TextDelta",
        partId: "a:1713033000000-0",
        delta: "the README now.",
      },
      {
        _tag: "TextDone",
        partId: "a:1713033000000-0",
        text: "I'll update the README now.",
      },
      {
        _tag: "StepStarted",
        stepId: RunStepId.make("call-1"),
        kind: "read",
        title: "read_file",
        detail: "README.md",
      },
      { _tag: "StepFinished", stepId: RunStepId.make("call-1"), outcome: "ok" },
      {
        _tag: "StepFinished",
        stepId: RunStepId.make("call-2"),
        outcome: "failed",
      },
      { _tag: "StateChanged", state: "review" },
      null,
    ]);
    expect(framed.at(-1)?.end).toBe(true);
    expect(framed[1]?.key).toBe("d:1713033000000-0");
    expect(Option.getOrNull(framed[1]?.cursor ?? Option.none())).toBe(
      "1713033000000-0"
    );
  });

  test("a stream error surfaces as a typed failure", () => {
    const decode = cursorDecoder();
    const failed = decode({
      event: "error",
      id: null,
      data: '{"code":"unauthorized","message":"Bad key"}',
    });
    expect(failed).toBeInstanceOf(HarnessError);
    expect((failed as HarnessError).reason).toBe("unauthorized");
  });

  test("ignores events it does not know", () => {
    const decode = cursorDecoder();
    expect(
      decode({ event: "thinking", id: "1", data: '{"text":"hm"}' })
    ).toEqual([]);
    expect(
      decode({ event: "status", id: null, data: '{"status":"WHO_KNOWS"}' })
    ).toEqual([]);
  });
});
