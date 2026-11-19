import { describe, expect, test } from "bun:test";
import {
  chatCommandView,
  chatMenuCommands,
} from "@/chat/commands/chat-commands";

describe("chat desktop commands", () => {
  test("the menu offers chat's commands and the shared app commands with their accelerators", () => {
    const menu = chatMenuCommands();
    expect(
      menu.map((command) => [command.group, command.label, command.accelerator])
    ).toEqual([
      ["Navigate", "Close tab", "CmdOrCtrl+W"],
      ["Navigate", "Notifications", undefined],
      ["Navigate", "Threads", undefined],
      ["Navigate", "Drafts & sent", undefined],
      ["Navigate", "Huddles", undefined],
      ["Navigate", "Later", undefined],
      ["Navigate", "Search", undefined],
      ["Compose", "New message", "CmdOrCtrl+N"],
      ["App", "Command menu", "CmdOrCtrl+K"],
      ["App", "Keyboard shortcuts", undefined],
      ["App", "Toggle sidebar", "CmdOrCtrl+B"],
      ["App", "Settings", "CmdOrCtrl+,"],
      ["App", "Toggle theme", undefined],
    ]);
    expect(
      menu.filter((command) => command.hint).map((command) => command.hint)
    ).toEqual(["?", "⇧ T"]);
  });

  test("Go commands open their chat view", () => {
    expect(chatCommandView("chat.threads")).toEqual({
      kind: "activity",
      tab: "threads",
    });
    expect(chatCommandView("chat.closeTab")).toBeNull();
  });
});
