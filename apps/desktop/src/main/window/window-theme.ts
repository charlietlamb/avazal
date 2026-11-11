import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { WindowTheme } from "@avazal/schema/desktop/desktop";
import { Either } from "effect";
import { app, BrowserWindow, nativeTheme } from "electron";
import { readWindowTheme } from "./window-state";

const BACKGROUND = { dark: "#010409", light: "#f8fafc" };

const themeFile = () => join(app.getPath("userData"), "window-theme.json");

const systemBackground = () =>
  nativeTheme.shouldUseDarkColors ? BACKGROUND.dark : BACKGROUND.light;

export const windowBackground = () =>
  readWindowTheme(themeFile())?.background ?? systemBackground();

export const setWindowTheme = (theme: WindowTheme | null) => {
  nativeTheme.themeSource = theme?.mode ?? "system";
  const background = theme?.background ?? systemBackground();
  for (const window of BrowserWindow.getAllWindows()) {
    window.setBackgroundColor(background);
  }
  const saved = Either.try({
    try: () => writeFileSync(themeFile(), JSON.stringify(theme)),
    catch: String,
  });
  if (Either.isLeft(saved)) {
    console.error(`window theme not saved: ${saved.left}`);
  }
};
