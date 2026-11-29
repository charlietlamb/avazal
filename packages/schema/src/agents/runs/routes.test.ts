import { describe, expect, test } from "bun:test";
import { Option } from "effect";
import { Provider } from "../connections/access";
import { harnessOfKey, harnessOfProvider } from "../connections/providers";
import { HARNESS_INFO } from "./catalog";
import { harnessesWith, KEY_AGENT_NAMES, routeOf } from "./routes";

describe("routes", () => {
  test("lists every vendor that takes an API key, without the scripted one", () => {
    expect(harnessesWith("key")).toEqual([
      "capy",
      "cursor",
      "devin",
      "claude",
      "codex",
      "hoplite",
    ]);
    expect(KEY_AGENT_NAMES).toBe(
      "Capy, Cursor, Devin, Claude Code, Codex or Hoplite"
    );
  });

  test("a Slack thread mirrors only Claude and Codex", () => {
    expect(harnessesWith("mirror")).toEqual(["claude", "codex"]);
    expect(routeOf("claude", "mirror")).toEqual(
      Option.some({ transport: "push", delivery: ["queue"], steps: false })
    );
    expect(routeOf("cursor", "mirror")).toEqual(Option.none());
  });

  test("recognises a key by its longest provider prefix", () => {
    expect(harnessOfKey("capy_abc")).toEqual(Option.some("capy"));
    expect(harnessOfKey("key_abc")).toEqual(Option.some("cursor"));
    expect(harnessOfKey("cog_abc")).toEqual(Option.some("devin"));
    expect(harnessOfKey("sk-ant-abc")).toEqual(Option.some("claude"));
    expect(harnessOfKey("sk-proj-abc")).toEqual(Option.some("codex"));
    expect(harnessOfKey("sk-abc")).toEqual(Option.some("codex"));
    expect(harnessOfKey("pk-abc")).toEqual(Option.none());
  });

  test("every provider belongs to exactly one harness", () => {
    for (const provider of Provider.literals) {
      expect(HARNESS_INFO[harnessOfProvider(provider)].provider).toBe(provider);
    }
  });
});
