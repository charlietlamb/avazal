import { describe, expect, test } from "bun:test";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { promptOf } from "./prompt-of";

const target = { handle: "claude", name: "Claude" };

const message = (author: ChatMessage["author"], deleted = false) =>
  ({ author, deletedAt: deleted ? new Date(0) : null }) as ChatMessage;

const member = message({ _tag: "Member", memberId: "U0ALICE" } as never);

describe("promptOf", () => {
  test.each([
    ["@claude what changed today?", "what changed today?"],
    ["hey @Claude, summarise this thread", "hey summarise this thread"],
    ["claude: ship it", "ship it"],
    ["Claude, are you there", "are you there"],
  ])("%s prompts with %s", (text, prompt) => {
    expect(promptOf(member, text, target)).toBe(prompt);
  });

  test.each([
    "claudette can you look",
    "I asked claude yesterday",
    "email@claude.dev",
    "@claude",
  ])("%s is not a prompt", (text) => {
    expect(promptOf(member, text, target)).toBeNull();
  });

  test("an identity never prompts itself", () => {
    const own = message({ _tag: "App", name: "Claude" } as never);
    expect(promptOf(own, "@claude again", target)).toBeNull();
  });

  test("deleted messages never prompt", () => {
    const gone = message(
      { _tag: "Member", memberId: "U0ALICE" } as never,
      true
    );
    expect(promptOf(gone, "@claude hi", target)).toBeNull();
  });
});
