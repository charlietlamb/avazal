import { resolve } from "node:path";
import { defineConfig } from "electron-vite";

const build = { sourcemap: false };

export default defineConfig({
  main: { build },
  preload: {
    build: {
      ...build,
      rollupOptions: {
        input: {
          index: resolve(import.meta.dirname, "src/preload/index.ts"),
          demo: resolve(import.meta.dirname, "src/preload/demo.ts"),
        },
      },
    },
  },
});
