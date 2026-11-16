import { expect, test } from "bun:test";
import { plainText } from "../../chat/messages/rich-text";
import { runStarted } from "./run-card";

test("Slack gets one link back to the prompt in Avazal", () => {
  const content = runStarted("capy", "https://app.avazal.com/o/chcv_1");
  expect(plainText(content)).toBe("Capy thread started in Avazal");
  expect(content.blocks[0]).toMatchObject({
    inlines: [{ _tag: "Link", url: "https://app.avazal.com/o/chcv_1" }],
  });
});
