import { describe, expect, test } from "bun:test";
import { parseSse } from "@avazal/schema/http/sse";
import { capyDecoder } from "../src/harness/capy/capy-events";
import { HarnessError } from "../src/harness/harness-error";

const DOCUMENTED = `event: status
data: {"threadId":"jam_01","status":"working"}
retry: 2000

event: tool_call
data: {"callId":"toolu_A","name":"bash","text":"Running the test suite"}

id: 01J1
event: transcript
data: {"id":"toolu_A","source":"tool","tool":"bash","text":"Running the test suite","createdAt":"x"}

event: assistant
data: {"callId":"toolu_B","text":"Tests pass. "}

event: assistant
data: {"callId":"toolu_B","text":"PR is up."}

id: 01J2
event: transcript
data: {"id":"01J2","source":"assistant","callId":"toolu_B","text":"Tests pass. PR is up.","createdAt":"x"}

event: heartbeat
data: {}

event: status
data: {"threadId":"jam_01","status":"idle"}

event: done
data: {}`;

const decodeAll = (text: string) => {
  const decode = capyDecoder();
  return text.split("\n\n").map((block) => {
    const frame = parseSse(block);
    return frame === null ? [] : decode(frame);
  });
};

describe("capy decoder, on the documented stream", () => {
  const frames = decodeAll(DOCUMENTED).flatMap((decoded) =>
    decoded instanceof HarnessError ? [] : decoded
  );
  const events = frames.flatMap(({ event }) => (event === null ? [] : [event]));

  test("maps every frame to the shared vocabulary", () => {
    expect(events.map((event) => event._tag)).toEqual([
      "StateChanged",
      "StepStarted",
      "StepStarted",
      "StepFinished",
      "TextDelta",
      "TextDelta",
      "TextDone",
      "StateChanged",
    ]);
  });

  test("live and committed tool frames share a dedupe key", () => {
    const starts = frames.filter(({ event }) => event?._tag === "StepStarted");
    expect(new Set(starts.map(({ key }) => key))).toEqual(
      new Set(["s:toolu_A"])
    );
  });

  test("the committed reply replaces the streamed fragments by callId", () => {
    expect(events[6]).toEqual({
      _tag: "TextDone",
      partId: "toolu_B",
      text: "Tests pass. PR is up.",
    });
  });

  test("transcript ids move the resume cursor and done ends the stream", () => {
    const cursors = frames.flatMap(({ cursor }) =>
      cursor._tag === "Some" ? [cursor.value] : []
    );
    expect(cursors).toEqual(["01J1", "01J2"]);
    expect(frames.at(-1)?.end).toBe(true);
  });

  test("idle maps to review, waiting to needs_input", () => {
    expect(events.at(-1)).toEqual({ _tag: "StateChanged", state: "review" });
    const [waiting] = decodeAll(
      'event: status\ndata: {"threadId":"j","status":"waiting"}'
    );
    expect(waiting).toMatchObject([
      { event: { _tag: "StateChanged", state: "needs_input" } },
    ]);
  });

  test("an error frame fails the stream and unknown frames are ignored", () => {
    const [error, unknown] = decodeAll(
      'event: error\ndata: {"code":"forbidden","message":"no access"}\n\nevent: future\ndata: {}'
    );
    expect(error).toBeInstanceOf(HarnessError);
    expect(error instanceof HarnessError && error.reason).toBe("rejected");
    expect(unknown).toEqual([]);
  });
});

describe("capy decoder, on unusual frames", () => {
  const decode = (event: string, data: string) =>
    capyDecoder()({ event, data, id: null });

  test("inherited object keys are not statuses", () => {
    expect(decode("status", '{"status":"constructor"}')).toEqual([]);
  });

  test("a tool's live call and its transcript entry are one step", () => {
    const steps = decode(
      "transcript",
      '{"id":"t1","source":"tool","tool":"bash","callId":"c1"}'
    );
    expect(Array.isArray(steps) && steps.map(({ event }) => event)).toEqual([
      { _tag: "StepStarted", stepId: "c1", kind: "run", title: "bash" },
      { _tag: "StepFinished", stepId: "c1", outcome: "ok", title: "bash" },
    ]);
  });

  test("a blank execute entry is titled by the tools it ran", () => {
    const steps = decode(
      "transcript",
      JSON.stringify({
        id: "t2",
        source: "tool",
        tool: "execute",
        text: "",
        calls: [
          { tool: "bash", durationMs: 1200 },
          { tool: "read_file", durationMs: 300 },
          { tool: "bash", durationMs: "Infinity" },
        ],
      })
    );
    expect(Array.isArray(steps) && steps[1]?.event).toEqual({
      _tag: "StepFinished",
      stepId: "t2",
      outcome: "ok",
      title: "bash, read_file",
      summary: "1.5s",
    });
  });

  test("a described tool entry keeps its inner calls in the summary", () => {
    const steps = decode(
      "transcript",
      JSON.stringify({
        id: "t3",
        source: "tool",
        tool: "execute",
        text: "Checking the credits dialog",
        calls: [{ tool: "bash", durationMs: 800 }],
      })
    );
    expect(Array.isArray(steps) && steps[1]?.event).toMatchObject({
      title: "Checking the credits dialog",
      summary: "bash · 0.8s",
    });
  });

  test("a user entry is the member's message from Capy", () => {
    expect(
      decode(
        "transcript",
        '{"id":"u1","source":"user","text":"Make it lighter","authorName":"Charlie"}'
      )
    ).toMatchObject([
      {
        event: {
          _tag: "UserMessage",
          messageId: "u1",
          text: "Make it lighter",
          by: "Charlie",
          via: "vendor",
        },
        key: "u:u1",
      },
    ]);
  });

  test("a blank live summary falls back to the tool and the committed entry names it", () => {
    const live = decode(
      "tool_call",
      '{"callId":"c2","name":"bash","text":" "}'
    );
    const committed = decode(
      "transcript",
      '{"id":"c2","source":"tool","tool":"bash","text":"Listing open PRs"}'
    );
    expect(Array.isArray(live) && live[0]?.event).toMatchObject({
      title: "bash",
    });
    expect(Array.isArray(committed) && committed[1]?.event).toMatchObject({
      _tag: "StepFinished",
      title: "Listing open PRs",
    });
  });

  test.each([
    ["rate_limited", "rate_limited"],
    ["unauthorized", "unauthorized"],
    ["quota_exceeded", "unavailable"],
  ])("error %s is %s", (code, reason) => {
    expect(
      decode("error", JSON.stringify({ code, message: "no" }))
    ).toMatchObject({ reason });
  });
});
