import type { MenuItemConstructorOptions } from "electron";

export interface DemoMenuActions {
  readonly openInBrowser: () => void;
  readonly reset: (reseed: boolean) => void;
  readonly stopAndQuit: () => void;
}

export const demoMenu = (
  actions: DemoMenuActions,
  busy: boolean
): MenuItemConstructorOptions => ({
  label: "Demo",
  submenu: [
    {
      id: "demo.reset",
      label: "Reset Demo",
      accelerator: "CmdOrCtrl+Shift+R",
      enabled: !busy,
      click: () => actions.reset(false),
    },
    {
      id: "demo.reseed",
      label: "Reset with Fresh Dates",
      enabled: !busy,
      click: () => actions.reset(true),
    },
    { type: "separator" },
    {
      id: "demo.browser",
      label: "Open in Browser",
      click: actions.openInBrowser,
    },
    { type: "separator" },
    {
      id: "demo.stop",
      label: "Stop Demo and Quit",
      enabled: !busy,
      click: actions.stopAndQuit,
    },
  ],
});
