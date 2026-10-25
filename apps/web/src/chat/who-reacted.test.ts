import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat-ids";
import type { Reaction } from "@avazal/schema/chat-message";
import { reactorParts } from "@/chat/who-reacted";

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
  test("lists others first and you last", () => {
    expect(
      whoReacted(
        { emoji: "eyes", count: 3, memberIds: [maya, me, daniel] },
        me,
        nameOf
      )
    ).toBe("Maya Chen, Daniel Ortiz and you reacted with :eyes:");
  });

  test("only you", () => {
    expect(
      whoReacted({ emoji: "tada", count: 1, memberIds: [me] }, me, nameOf)
    ).toBe("You reacted with :tada:");
  });

  test("counts members the provider left out", () => {
    expect(
      whoReacted({ emoji: "+1", count: 4, memberIds: [maya] }, me, nameOf)
    ).toBe("Maya Chen and 3 others reacted with :+1:");
  });
});
