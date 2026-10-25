import { mock } from "bun:test";

mock.module("electron", () => ({
  app: { isPackaged: false, getPath: () => "/tmp", name: "Avazal" },
  ipcMain: {},
  Menu: {},
  nativeTheme: {},
  net: {},
  protocol: {},
  safeStorage: {},
  session: {},
  shell: {},
}));
