import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { Reaction } from "@avazal/schema/chat/messages/message";
import { reactedWith, reactorParts } from "@/chat/emoji/who-reacted";

const me = ExternalId.make("U0ME");
const maya = ExternalId.make("U0MAYA");
const daniel = ExternalId.make("U0DANIEL");
const names: Record<string, string> = {
  U0MAYA: "Maya Chen",
  U0DANIEL: "Daniel Ortiz",
};
const nameOf = (id: ExternalId) => names[id] ?? id;

const whoReacted = (
  reaction: Reaction,
  viewer: ExternalId,
  name: (id: ExternalId) => string
) =>
  reactorParts(reaction, viewer)
    .map((part) => (part.kind === "text" ? part.text : name(part.memberId)))
    .join("");

describe("reactorParts", () => {
  test("lists you first, then the others", () => {
    expect(
      whoReacted(
        { emoji: "eyes", count: 3, memberIds: [maya, me, daniel] },
        me,
        nameOf
      )
    ).toBe("You, Maya Chen and Daniel Ortiz");
  });

  test("only you", () => {
    expect(
      whoReacted({ emoji: "tada", count: 1, memberIds: [me] }, me, nameOf)
    ).toBe("You");
  });

  test("counts members the provider left out", () => {
    expect(
      whoReacted({ emoji: "+1", count: 4, memberIds: [maya] }, me, nameOf)
    ).toBe("Maya Chen and 3 others");
  });
});

describe("reactedWith", () => {
  const reactions: readonly Reaction[] = [
    { emoji: "eyes", count: 2, memberIds: [maya, me] },
    { emoji: "tada", count: 1, memberIds: [daniel] },
  ];

  test("is true only for an emoji you reacted with", () => {
    expect(reactedWith(reactions, "eyes", me)).toBe(true);
    expect(reactedWith(reactions, "tada", me)).toBe(false);
    expect(reactedWith(reactions, "fire", me)).toBe(false);
  });

  test("is false while you are unknown", () => {
    expect(reactedWith(reactions, "eyes", null)).toBe(false);
  });
});
