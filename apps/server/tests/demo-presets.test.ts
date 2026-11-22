import { describe, expect, test } from "bun:test";
import { chatBoard } from "@avazal/fixtures/chat-boards";
import { DEMO_EVENTS } from "@avazal/schema/dev/demo-triggers";
import { DEMO_CATALOGUE } from "../src/dev/demo/demo-triggers";
import { DEMO_PRESETS, DEMO_STORIES } from "../src/dev/demo/presets";

const board = chatBoard(new Date());
const people = new Set(
  board.members.flatMap(({ name, displayName }) => [name, displayName])
);
const places = new Set([
  ...board.conversations.flatMap(({ fields }) =>
    fields.name === undefined ? [] : [`#${fields.name}`]
  ),
  ...people,
]);

describe("demo presets", () => {
  test("every event has at least two presets", () => {
    for (const event of DEMO_EVENTS) {
      expect(Object.keys(DEMO_PRESETS[event]).length).toBeGreaterThanOrEqual(2);
    }
  });

  test("every Slack preset names a seeded member and channel", () => {
    for (const { event, presets } of DEMO_CATALOGUE.events) {
      if (event === "email") {
        continue;
      }
      for (const { args } of presets) {
        expect(people).toContain(args.from ?? "");
        if (args.channel !== undefined) {
          expect(places).toContain(args.channel);
        }
      }
    }
  });

  test("every story step fires an existing preset", () => {
    for (const { steps } of Object.values(DEMO_STORIES)) {
      for (const { event, preset } of steps) {
        expect(DEMO_PRESETS[event][preset]).toBeDefined();
      }
    }
  });
});
