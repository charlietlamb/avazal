import { describe, expect, test } from "bun:test";
import { Effect, Option } from "effect";
import { hopliteDecoder } from "../src/harness/hoplite/hoplite-events";
import fixture from "./fixtures/routes/hoplite-key.json";

const messages = Effect.succeed(fixture.messages);

const decoded = () => {
  const decode = hopliteDecoder(messages)();
  return Effect.runPromise(
    Effect.forEach(fixture.events, ({ event, data }) => {
      const frame = decode({
        event,
        id: data.cursor,
        data: JSON.stringify(data),
      });
      return Effect.isEffect(frame) ? frame : Effect.succeed(frame);
    }).pipe(Effect.map((frames) => frames.flat()))
  );
};

describe("hoplite events", () => {
  test("turns the recorded key run into state, text and an end", async () => {
    const frames = await decoded();
    expect(frames.map(({ event }) => event)).toEqual([
      { _tag: "StateChanged", state: "working" },
      {
        _tag: "TextDone",
        partId: "msg_run_ab5dd0bc0d35400fad521ef55736485f_final_s0",
        text: "ok",
      },
      { _tag: "StateChanged", state: "review" },
      null,
    ]);
    expect(frames.at(-1)?.end).toBe(true);
  });

  test("resumes from the cursor of the last frame each event produced", async () => {
    const frames = await decoded();
    const done = fixture.events.find(({ event }) => event === "run.completed");
    expect(frames.at(-2)?.cursor).toEqual(
      Option.fromNullable(done?.data.cursor)
    );
    expect(new Set(frames.map(({ key }) => key)).size).toBe(frames.length);
  });
});
