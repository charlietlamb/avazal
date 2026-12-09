import tailwind from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [tailwind()],
  build: {
    cssCodeSplit: true,
    lib: {
      entry: "src/styles.css",
      formats: ["es"],
      cssFileName: "admin",
    },
    rolldownOptions: {
      output: { assetFileNames: "admin[extname]" },
    },
  },
});
