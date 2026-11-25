import { describe, expect, test } from "bun:test";
import type { MenuItemConstructorOptions } from "electron";
import { menuTemplate } from "./menu";

const COMMANDS = [
  { id: "go.inbox", label: "Go to inbox", group: "Navigate", hint: "G I" },
  {
    id: "thread.close",
    label: "Close tab",
    group: "Navigate",
    accelerator: "CmdOrCtrl+W",
  },
  { id: "thread.done", label: "Mark done", group: "Thread", accelerator: "E" },
  {
    id: "compose.open",
    label: "Compose",
    group: "Compose",
    accelerator: "CmdOrCtrl+N",
  },
  {
    id: "menu.toggle",
    label: "Command menu",
    group: "App",
    accelerator: "CmdOrCtrl+K",
  },
  {
    id: "settings.open",
    label: "Settings",
    group: "App",
    accelerator: "CmdOrCtrl+,",
  },
  { id: "theme.toggle", label: "Toggle theme", group: "App", accelerator: "T" },
];

const submenu = (template: MenuItemConstructorOptions[], label: string) =>
  (template.find((item) => item.label === label)?.submenu ??
    []) as MenuItemConstructorOptions[];

describe("native menu", () => {
  test("app items follow About in the app menu", () => {
    const check = { label: "Check for Updates…" };
    const [appMenu] = menuTemplate(COMMANDS, () => undefined, false, {
      appItems: [check],
    });
    const items = appMenu?.submenu as MenuItemConstructorOptions[];
    expect(items.slice(0, 2)).toEqual([{ role: "about" }, check]);
  });
  test("view menu zooms like a browser with cmd plus, minus and zero", () => {
    const view = submenu(
      menuTemplate(COMMANDS, () => undefined, false),
      "View"
    );
    expect(
      view.filter((item) => item.role?.toLowerCase().includes("zoom"))
    ).toEqual([
      { role: "resetZoom" },
      { role: "zoomIn" },
      { role: "zoomIn", accelerator: "CmdOrCtrl+=", visible: false },
      { role: "zoomOut" },
    ]);
  });
  test("single-letter shortcuts stay in the renderer so typing cannot trigger menus", () => {
    const template = menuTemplate(COMMANDS, () => undefined, false);
    const theme = submenu(template, "View").find(
      (item) => item.id === "theme.toggle"
    );
    expect(theme?.accelerator).toBeUndefined();
    expect(theme?.label).toBe("Toggle theme    T");
    expect(submenu(template, "Thread")[0]?.accelerator).toBeUndefined();
  });
  test("puts commands in their menus and sends their id on click", () => {
    const sent: string[] = [];
    const template = menuTemplate(COMMANDS, (id) => sent.push(id), false);
    expect(submenu(template, "Go").map((item) => item.label)).toEqual([
      "Go to inbox    G I",
      "Close tab",
    ]);
    const done = submenu(template, "Thread")[0];
    done?.click?.({} as never, undefined, {} as never);
    expect(sent).toEqual(["thread.done"]);
  });

  test("shows accelerators without registering them, so the page keeps every key", () => {
    const template = menuTemplate(COMMANDS, () => undefined, false);
    const compose = submenu(template, "Compose")[0];
    expect(compose?.accelerator).toBe("CmdOrCtrl+N");
    expect(compose?.registerAccelerator).toBe(false);
  });

  test("settings sits in the app menu and dev tools only in development", () => {
    const release = menuTemplate(COMMANDS, () => undefined, false);
    expect(
      submenu(release, "Avazal").some((item) => item.label === "Settings")
    ).toBe(true);
    expect(
      submenu(release, "View").some((item) => item.role === "toggleDevTools")
    ).toBe(false);
    const dev = menuTemplate(COMMANDS, () => undefined, true);
    expect(
      submenu(dev, "View").some((item) => item.role === "toggleDevTools")
    ).toBe(true);
  });

  test("a surface without thread commands gets no empty Thread menu", () => {
    const chat = COMMANDS.filter((command) => command.group !== "Thread");
    const labels = menuTemplate(chat, () => undefined, false).map(
      (item) => item.label
    );
    expect(labels).toContain("Go");
    expect(labels).not.toContain("Thread");
  });
});
