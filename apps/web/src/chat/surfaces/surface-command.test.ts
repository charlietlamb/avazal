import { describe, expect, test } from "bun:test";
import { textSection } from "@avazal/schema/chat/messages/rich-text";
import {
  surfaceCommandOf,
  surfaceKinds,
  withSurfaceCommands,
} from "@/chat/surfaces/surface-command";

const slack = {
  name: "/remind",
  usage: "",
  description: "Set a reminder",
  app: null,
};

const BOTH = ["canvas", "list"] as const;

describe("surfaceCommandOf", () => {
  test("reads the canvas and list titles", () => {
    expect(
      surfaceCommandOf(textSection("/canvas  Launch retro "), BOTH)
    ).toEqual({ kind: "canvas", title: "Launch retro" });
    expect(surfaceCommandOf(textSection("/List Tracker"), BOTH)).toEqual({
      kind: "list",
      title: "Tracker",
    });
  });

  test("falls back to Untitled", () => {
    expect(surfaceCommandOf(textSection("/canvas"), BOTH)).toEqual({
      kind: "canvas",
      title: "Untitled",
    });
  });

  test("ignores other text, commands and kinds the workspace lacks", () => {
    expect(surfaceCommandOf(textSection("/canvases"), BOTH)).toBeNull();
    expect(surfaceCommandOf(textSection("make a /canvas"), BOTH)).toBeNull();
    expect(surfaceCommandOf(textSection("/remind me"), BOTH)).toBeNull();
    expect(surfaceCommandOf(textSection("/list x"), ["canvas"])).toBeNull();
  });
});

describe("surfaceKinds", () => {
  test("follows the workspace capabilities outside threads", () => {
    expect(surfaceKinds({ canvases: true, lists: false }, null)).toEqual([
      "canvas",
    ]);
    expect(surfaceKinds({ canvases: true, lists: true }, null)).toEqual(BOTH);
    expect(surfaceKinds({ canvases: true, lists: true }, "1.2")).toEqual([]);
    expect(surfaceKinds(null, null)).toEqual([]);
  });
});

describe("withSurfaceCommands", () => {
  test("puts own commands first and drops Slack's copies", () => {
    const names = withSurfaceCommands(
      [slack, { ...slack, name: "/canvas" }, { ...slack, name: "/list" }],
      BOTH
    ).map((command) => command.name);
    expect(names).toEqual(["/canvas", "/list", "/remind"]);
  });

  test("leaves commands alone when surfaces are off", () => {
    expect(withSurfaceCommands([slack], [])).toEqual([slack]);
  });
});
