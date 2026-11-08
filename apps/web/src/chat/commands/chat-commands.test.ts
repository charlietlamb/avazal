import { describe, expect, test } from "bun:test";
import {
  chatCommandView,
  chatDesktopCommand,
  chatMenuCommands,
} from "@/chat/commands/chat-commands";

const press = (key: string, metaKey = true) => ({
  altKey: false,
  ctrlKey: false,
  key,
  metaKey,
  shiftKey: false,
});

describe("chat desktop commands", () => {
  test("the menu offers chat's commands and the shared sidebar toggle with their accelerators", () => {
    const menu = chatMenuCommands();
    expect(
      menu.map((command) => [command.group, command.label, command.accelerator])
    ).toEqual([
      ["Navigate", "Close tab", "CmdOrCtrl+W"],
      ["Navigate", "Activity", undefined],
      ["Navigate", "Threads", undefined],
      ["Navigate", "Drafts & sent", undefined],
      ["Navigate", "Huddles", undefined],
      ["Navigate", "Later", undefined],
      ["Navigate", "Search", undefined],
      ["Compose", "New message", "CmdOrCtrl+N"],
      ["App", "Settings", "CmdOrCtrl+,"],
      ["App", "Toggle sidebar", "CmdOrCtrl+B"],
    ]);
  });

  test("⌘W, ⌘N and ⌘, are chat's; plain letters and reserved keys are not", () => {
    expect(chatDesktopCommand(press("w"))).toBe("chat.closeTab");
    expect(chatDesktopCommand(press("n"))).toBe("chat.newMessage");
    expect(chatDesktopCommand(press(","))).toBe("settings.open");
    expect(chatDesktopCommand(press("w", false))).toBeNull();
    expect(chatDesktopCommand(press("t"))).toBeNull();
    expect(chatDesktopCommand(press("1"))).toBeNull();
    expect(chatDesktopCommand(press("["))).toBeNull();
  });

  test("Go commands open their chat view", () => {
    expect(chatCommandView("chat.threads")).toEqual({ kind: "threads" });
    expect(chatCommandView("chat.closeTab")).toBeNull();
  });
});
