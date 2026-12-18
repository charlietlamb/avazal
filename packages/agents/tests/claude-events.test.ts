import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type ClaudeEvent,
  claudeDecoder,
  isSettled,
} from "@avazal/harnesses/claude/claude-events";
import type { Framed } from "@avazal/harnesses/harness";
import { parseSse } from "@avazal/harnesses/schema/sse";
import { foldAll } from "@avazal/schema/agents/runs/fold";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { emptyTranscript } from "@avazal/schema/agents/runs/transcript";

const fixture = readFileSync(
  join(import.meta.dir, "fixtures/claude-stream.sse"),
  "utf8"
);

const framesOf = (text: string): Framed[] => {
  const decode = claudeDecoder();
  return text.split("\n\n").flatMap((block) => {
    const frame = parseSse(block);
    return frame === null ? [] : decode(frame);
  });
};

const transcriptOf = (frames: readonly Framed[]) =>
  foldAll(
    emptyTranscript,
    frames.flatMap(({ event }, index) =>
      event === null
        ? []
        : [
            {
              runId: "arun_x" as AgentRunId,
              seq: index + 1,
              at: new Date(0),
              event,
            },
          ]
    )
  );

describe("claude events from a synthetic session", () => {
  const frames = framesOf(fixture);

  test("the tool call becomes one finished step with its output", () => {
    const steps = transcriptOf(frames).parts.find(
      (part) => part._tag === "Steps"
    );
    expect(steps?._tag === "Steps" && steps.steps).toMatchObject([
      {
        kind: "run",
        title: "echo hello from the fixture",
        output: "hello from the fixture\n",
        outcome: "ok",
      },
    ]);
  });

  test("streamed deltas settle into the buffered message", () => {
    const deltas = frames.filter(({ event }) => event?._tag === "TextDelta");
    expect(deltas.length).toBe(3);
    const text = transcriptOf(frames).parts.at(-1);
    expect(text).toMatchObject({
      _tag: "Text",
      text: "The command printed: `hello from the fixture`.",
      streaming: false,
    });
  });

  test("the idle stop ends the stream in review", () => {
    expect(transcriptOf(frames).state).toBe("review");
    expect(frames.filter((framed) => framed.end).length).toBe(1);
    expect(frames.at(-1)?.end).toBe(true);
  });

  test("every persisted event moves the cursor and dedupes by id", () => {
    const keyed = frames.filter(({ key }) => key !== null);
    expect(new Set(keyed.map(({ key }) => key)).size).toBe(keyed.length);
    expect(frames.some(({ cursor }) => cursor._tag === "Some")).toBe(true);
  });
});

describe("isSettled", () => {
  const event = (type: string): ClaudeEvent => ({ type });

  test("idle after running is settled", () => {
    expect(
      isSettled([event("session.status_running"), event("session.status_idle")])
    ).toBe(true);
  });

  test("a message queued after idle wakes the session", () => {
    expect(
      isSettled([event("session.status_idle"), event("user.message")])
    ).toBe(false);
  });

  test("a fresh history is not settled", () => {
    expect(isSettled([])).toBe(false);
  });
});
