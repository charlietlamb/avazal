import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { port: 3005 },
  ssr: { noExternal: [/^@avazal\//] },
  plugins: [
    tailwindcss(),
    tanstackStart(),
    nitro({
      compressPublicAssets: true,
      handlers: [
        { route: "/v1/mail/image/**", handler: "./src/server/image-proxy.ts" },
        {
          route: "/v1/chat/workspaces/*/files/**",
          handler: "./src/server/image-proxy.ts",
        },
      ],
    }),
    viteReact(),
  ],
});
