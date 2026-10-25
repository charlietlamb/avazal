import { defineConfig } from "electron-vite";

const build = { sourcemap: false };

export default defineConfig({
  main: { build },
  preload: { build },
});
