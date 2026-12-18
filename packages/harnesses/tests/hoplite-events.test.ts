import { describe, expect, test } from "bun:test";
import { Effect, Option } from "effect";
import { hopliteDecoder } from "../src/hoplite/hoplite-events";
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
  test("emits state and text for the current run and filters unrelated messages", async () => {
    const frames = await decoded();
    expect(frames.map(({ event }) => event)).toEqual([
      { _tag: "StateChanged", state: "working" },
      {
        _tag: "TextDone",
        partId: "message_fixture_reply",
        text: "Hello from the fixture.",
      },
      { _tag: "StateChanged", state: "review" },
      null,
    ]);
    expect(frames.at(-1)?.end).toBe(true);
  });

  test("resumes from the cursor of the last frame each event produced", async () => {
    const frames = await decoded();
    const cursorOf = (type: string) =>
      Option.fromNullable(
        fixture.events.find(({ event }) => event === type)?.data.cursor
      );
    expect(frames.map(({ cursor }) => cursor)).toEqual([
      cursorOf("run.running"),
      Option.none(),
      cursorOf("run.completed"),
      Option.none(),
    ]);
    expect(new Set(frames.map(({ key }) => key)).size).toBe(frames.length);
  });
});
