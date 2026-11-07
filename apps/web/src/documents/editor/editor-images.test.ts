import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { slackImageHrefAt } from "@/documents/editor/editor-images";

const FILES = (fileId: string, variant: "thumb" | "full") =>
  `/v1/chat/workspaces/W1/files/${fileId}?variant=${variant}`;

const image = (fileId: string | null) => {
  const element = new Window().document.createElement("img");
  if (fileId !== null) {
    element.dataset.slackFile = fileId;
  }
  return element as unknown as Element;
};

const click = (
  target: Element,
  keys: Partial<Record<"metaKey" | "shiftKey", boolean>> = {}
) => ({
  altKey: false,
  button: 0,
  ctrlKey: false,
  metaKey: keys.metaKey ?? false,
  shiftKey: keys.shiftKey ?? false,
  target,
});

describe("Slack images in the rich editor", () => {
  test("a plain click on a Slack image opens the full file through the proxy", () => {
    expect(slackImageHrefAt(click(image("F1")), FILES)).toBe(
      "/v1/chat/workspaces/W1/files/F1?variant=full"
    );
  });

  test("other images and modified clicks keep editor behaviour", () => {
    expect(slackImageHrefAt(click(image(null)), FILES)).toBeNull();
    expect(
      slackImageHrefAt(click(image("F1"), { shiftKey: true }), FILES)
    ).toBeNull();
    expect(slackImageHrefAt(click(image("F1")), () => null)).toBeNull();
  });
});
