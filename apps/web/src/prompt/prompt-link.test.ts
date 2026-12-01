import { describe, expect, test } from "bun:test";
import { refsPointAt } from "@avazal/schema/ambient/triggers/prompt";
import { toConversationId } from "@avazal/schema/chat/ids";
import { linkedPrompt } from "@/prompt/prompt-link";

const CHANNELS = [
  { id: toConversationId("chcv_shipped"), name: "shipped" },
  { id: toConversationId("chcv_eng"), name: "eng" },
];

describe("linked prompts", () => {
  test("known #names become references at their own words", () => {
    const text = "Post a changelog from #shipped to #eng, then #shipped again";
    const { refs } = linkedPrompt(text, CHANNELS);
    expect(refs.map(({ id, start }) => [id, start])).toEqual([
      ["chcv_shipped", 22],
      ["chcv_eng", 34],
      ["chcv_shipped", 45],
    ]);
    expect(refsPointAt(text, refs)).toBe(true);
  });

  test("unknown #names stay plain text", () => {
    expect(linkedPrompt("Watch #nowhere", CHANNELS).refs).toEqual([]);
  });
});
