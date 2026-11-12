import { describe, expect, test } from "bun:test";
import type { ConversationId } from "../chat/ids";
import { reaches } from "./identity";

const general = "conv_general" as ConversationId;
const random = "conv_random" as ConversationId;

describe("reaches", () => {
  test("a key without an identity posts wherever its owner can", () => {
    expect(reaches(undefined, general)).toBe(true);
  });

  test("owner reach posts wherever its owner can", () => {
    expect(reaches({ _tag: "Owner" }, general)).toBe(true);
  });

  test("channel reach posts only to the chosen channels", () => {
    const reach = { _tag: "Channels", conversationIds: [general] } as const;
    expect(reaches(reach, general)).toBe(true);
    expect(reaches(reach, random)).toBe(false);
  });
});
