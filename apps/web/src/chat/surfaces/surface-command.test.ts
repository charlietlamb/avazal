import { describe, expect, test } from "bun:test";
import { textSection } from "@avazal/schema/chat/messages/rich-text";
import {
  surfaceCommandOf,
  withSurfaceCommands,
} from "@/chat/surfaces/surface-command";

const slack = {
  name: "/remind",
  usage: "",
  description: "Set a reminder",
  app: null,
};

describe("surfaceCommandOf", () => {
  test("reads the canvas title", () => {
    expect(surfaceCommandOf(textSection("/canvas  Launch retro "))).toEqual({
      _tag: "Canvas",
      title: "Launch retro",
    });
  });

  test("falls back to Untitled", () => {
    expect(surfaceCommandOf(textSection("/canvas"))).toEqual({
      _tag: "Canvas",
      title: "Untitled",
    });
  });

  test("ignores other text and commands", () => {
    expect(surfaceCommandOf(textSection("/canvases"))).toBeNull();
    expect(surfaceCommandOf(textSection("make a /canvas"))).toBeNull();
    expect(surfaceCommandOf(textSection("/remind me"))).toBeNull();
  });
});

describe("withSurfaceCommands", () => {
  test("puts /canvas first and drops Slack's own copy", () => {
    const names = withSurfaceCommands(
      [slack, { ...slack, name: "/canvas" }],
      true
    ).map((command) => command.name);
    expect(names).toEqual(["/canvas", "/remind"]);
  });

  test("leaves commands alone when canvases are off", () => {
    expect(withSurfaceCommands([slack], false)).toEqual([slack]);
  });
});
