import { describe, expect, test } from "bun:test";
import { BotMessage } from "@avazal/schema/slack/messages";
import { renderDescribeOff } from "@avazal/slack/render/describe";
import { assertProperty } from "@avazal/testing/property/runs";
import { hasSlackControl, hostileText } from "@avazal/testing/property/strings";
import { FastCheck, Schema } from "effect";

const decodeMessage = Schema.decodeUnknownSync(Schema.parseJson(BotMessage), {
  onExcessProperty: "error",
});

describe("renderDescribeOff", () => {
  test("reproduces the triggers-off fixture, with no pointer to Settings", async () => {
    const fixture = await Bun.file(
      new URL("../../fixtures/blocks/dm-describe-off.json", import.meta.url)
    ).text();
    const message = renderDescribeOff("Autumn");
    expect(message).toEqual(decodeMessage(fixture));
    expect(JSON.stringify(message)).not.toContain("Settings");
  });

  test("a hostile workspace name never fires a mention or link", () =>
    assertProperty(
      FastCheck.property(hostileText(), (name) => {
        const message = renderDescribeOff(name);
        return [
          message.text,
          ...message.blocks.map((block) => JSON.stringify(block)),
        ].every((text) => !hasSlackControl(text));
      })
    ));
});
