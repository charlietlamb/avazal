import { expect, test } from "bun:test";
import { disconnectCopy } from "@/chat/workspace/workspace-copy";

test("disconnecting a workspace names it and says the provider is untouched", () => {
  expect(disconnectCopy({ name: "Autumn", provider: "slack" })).toEqual({
    title: "Disconnect Autumn?",
    description:
      "Avazal stops syncing Autumn and deletes its messages and files from Avazal. Slack is untouched.",
    confirmLabel: "Disconnect",
  });
});
