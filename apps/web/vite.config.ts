import { readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import { compilerCache } from "./scripts/compiler-cache";

const desktop = process.env.AVAZAL_TARGET === "desktop";
const port = Number(process.env.PORT ?? 3005);
const readableBuild = process.env.AVAZAL_READABLE_BUILD === "1";

const WORKSPACE_PACKAGE = /^@avazal\//;
const TSX = /\.tsx$/;

/* On Vercel, absolute proxy rules compile to CDN rewrites, so API traffic and
   long-lived event streams skip the function. Local http stacks keep the
   in-app proxy (`src/lib/server/proxy.ts`). */
const apiOrigin = process.env.AUTH_SERVER_URL ?? "";
const API_PREFIXES = ["/v1", "/api"];
const apiRewrites =
  !desktop && apiOrigin.startsWith("https://")
    ? Object.fromEntries(
        API_PREFIXES.map((prefix) => [
          `${prefix}/**`,
          { proxy: { to: `${new URL(prefix, apiOrigin).href}/**` } },
        ])
      )
    : {};

const HANDOFF_MODULES = [
  "./src/routes/__root.tsx",
  "./src/routes/desktop/*.tsx",
  "./src/components/desktop/*.{ts,tsx}",
];

export default defineConfig(({ command }) => ({
  define: {
    "import.meta.env.VITE_BUILD_ID": JSON.stringify(String(Date.now())),
  },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    port,
    warmup: { clientFiles: HANDOFF_MODULES, ssrFiles: HANDOFF_MODULES },
    ...(desktop ? { hmr: { host: "localhost", port, clientPort: port } } : {}),
  },
  preview: { host: "127.0.0.1" },
  ssr: { noExternal: [WORKSPACE_PACKAGE] },
  ...(readableBuild ? { build: { minify: false } } : {}),
  plugins: [
    tailwindcss(),
    tanstackStart(desktop ? { spa: { enabled: true } } : {}),
    nitro({
      compressPublicAssets: !desktop,
      routeRules: apiRewrites,
      ...(desktop ? { output: { dir: ".output-desktop" } } : {}),
      handlers: [
        { route: "/v1/mail/image/**", handler: "./src/server/image-proxy.ts" },
        { route: "/v1/links/icon", handler: "./src/server/image-proxy.ts" },
        { route: "/v1/links/image", handler: "./src/server/image-proxy.ts" },
        {
          route: "/v1/agents/pictures/*",
          handler: "./src/server/image-proxy.ts",
        },
        {
          route: "/v1/chat/workspaces/:workspace/files/**",
          handler: "./src/server/image-proxy.ts",
        },
      ],
    }),
    viteReact(),
    ...(command === "build"
      ? [
          compilerCache(
            babel({
              include: [TSX],
              parallel: availableParallelism(),
              sourceMap: false,
              presets: [reactCompilerPreset()],
            }),
            {
              dir: fileURLToPath(
                new URL("./node_modules/.cache/react-compiler", import.meta.url)
              ),
              salt: readFileSync(
                new URL("../../bun.lock", import.meta.url),
                "utf8"
              ),
            }
          ),
        ]
      : []),
  ],
}));
