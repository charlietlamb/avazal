import { describe, expect, test } from "bun:test";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import type { CanvasEntry } from "@avazal/schema/chat/surfaces";
import {
  type PromptSources,
  promptSuggestionKey,
  promptSuggestions,
  suggestionRef,
} from "@/prompt/prompt-suggestions";
import { placesFor } from "@/triggers/places";

const channel = (id: string, name: string) =>
  ({
    id,
    name,
    kind: "channel",
    archived: false,
    isMember: true,
  }) as unknown as Conversation;

const person = (externalId: string, name: string) =>
  ({
    externalId,
    name,
    displayName: name,
    kind: "person",
    deleted: false,
  }) as unknown as Member;

const list = (fileId: string, title: string) =>
  ({
    conversationId: "chcv_eng",
    fileId,
    kind: "list",
    title,
  }) as unknown as CanvasEntry;

const sources = (scope: "personal" | "team"): PromptSources => ({
  agents: [
    { detail: null, harness: "avazal", id: "avazal", label: "Avazal" },
    { detail: "Yours", harness: "claude", id: "acred_c", label: "Claude" },
  ],
  channels: [
    channel("chcv_shipped", "shipped"),
    channel("chcv_support", "support"),
  ],
  lists: [list("F_ROAD", "Roadmap")],
  people: [person("U_MAYA", "Maya Chen")],
  places: placesFor(scope),
});

const kinds = (scope: "personal" | "team", trigger: "#" | "@", query = "") =>
  promptSuggestions(sources(scope), trigger, query).map(suggestionRef);

describe("prompt suggestions", () => {
  test("# offers channels, places and lists", () => {
    expect(
      kinds("personal", "#").map(({ kind, label }) => `${kind}:${label}`)
    ).toEqual([
      "channel:shipped",
      "channel:support",
      "channel:DMs",
      "channel:Email",
      "channel:Slack Connect",
      "list:Roadmap",
    ]);
  });

  test("# narrows by what was typed", () => {
    expect(kinds("personal", "#", "sh").map(({ id }) => id)).toEqual([
      "chcv_shipped",
    ]);
  });

  test("a team trigger never offers DMs or email", () => {
    const ids = kinds("team", "#").map(({ id }) => id);
    expect(ids).toContain("@slack-connect");
    expect(ids).not.toContain("@dms");
    expect(ids).not.toContain("@email");
  });

  test("@ offers agents then people, with exact ids", () => {
    expect(kinds("personal", "@")).toEqual([
      { kind: "agent", id: "avazal", label: "Avazal" },
      { kind: "agent", id: "acred_c", label: "Claude" },
      { kind: "person", id: "member:U_MAYA", label: "Maya Chen" },
    ]);
  });

  test("a list reference carries its conversation and list", () => {
    const [roadmap] = kinds("personal", "#", "road");
    expect(roadmap?.kind).toBe("list");
    expect(roadmap?.id).toContain("F_ROAD");
    expect(roadmap?.id).toContain("chcv_eng");
  });

  test("keys are unique per suggestion", () => {
    const keys = promptSuggestions(sources("personal"), "#", "").map(
      promptSuggestionKey
    );
    expect(new Set(keys).size).toBe(keys.length);
  });
});
