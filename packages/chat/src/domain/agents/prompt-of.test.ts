import { describe, expect, test } from "bun:test";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { heardFrom, promptOf } from "./prompt-of";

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

  test.each([
    "review-bot",
    "review-",
    "review--",
  ])("routes the complete %s handle without matching a prefix", (handle) => {
    const addressed = { handle, name: "Reviewer" };
    expect(promptOf(member, `@${handle} check this`, addressed)).toBe(
      "check this"
    );
    expect(promptOf(member, `@${handle}, check this`, addressed)).toBe(
      "check this"
    );
    expect(
      promptOf(member, `@${handle} check this`, {
        handle: "review",
        name: "Review",
      })
    ).toBeNull();
  });

  test("deleted messages never prompt", () => {
    const gone = message(
      { _tag: "Member", memberId: "U0ALICE" } as never,
      true
    );
    expect(promptOf(gone, "@claude hi", target)).toBeNull();
  });
});

describe("heardFrom", () => {
  const owner = "U0ALICE" as never;
  const stranger = message({ _tag: "Member", memberId: "U0BOB" } as never);

  test("an owner-only identity hears only its owner", () => {
    expect(heardFrom(member, "owner", owner)).toBe(true);
    expect(heardFrom(stranger, "owner", owner)).toBe(false);
  });

  test("an org identity hears every member", () => {
    expect(heardFrom(stranger, "org", owner)).toBe(true);
  });
});
