import { expect, test } from "bun:test";
import type { TranscriptPart } from "@avazal/schema/agents/runs/transcript";
import { userRole } from "@/agents/thread-roles";

const user = (id: string, delivery: "queue" | null): TranscriptPart => ({
  _tag: "User",
  id,
  text: id,
  images: [],
  by: "Maya",
  via: "slack",
  delivery,
  at: new Date(0),
});

const text: TranscriptPart = {
  _tag: "Text",
  id: "t",
  text: "hi",
  streaming: false,
};

test("the first user part is the prompt", () => {
  expect(userRole([user("a", null), text], 0)).toBe("prompt");
});

test("a queued message after the last text is queued", () => {
  expect(userRole([user("a", null), text, user("b", "queue")], 2)).toBe(
    "queued"
  );
});

test("a queued message before later text was delivered", () => {
  expect(userRole([user("a", null), user("b", "queue"), text], 1)).toBe(
    "message"
  );
});
