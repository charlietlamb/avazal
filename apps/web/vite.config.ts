import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import { compilerCache } from "./scripts/compiler-cache";
import { crawlerRewrites } from "./scripts/crawler-rewrite";
import { previewAuth } from "./scripts/preview-auth";
import { LEDGER_PATH } from "./src/oauth/ledger-auth-path";

const desktop = process.env.AVAZAL_TARGET === "desktop";
const port = Number(process.env.PORT ?? 3005);
const readableBuild = process.env.AVAZAL_READABLE_BUILD === "1";

const WORKSPACE_PACKAGE = /^@avazal\//;
const TSX = /\.tsx$/;
const TEST_FILE = /\.test\.tsx?$/;

const demoSite = process.env.VITE_DEMO_SITE === "true";
const apiOrigin = process.env.AUTH_SERVER_URL ?? "";
const API_PREFIXES = ["/v1", "/api"];
const proxiesApi = !(desktop || demoSite) && apiOrigin.startsWith("https://");
const apiRewrites = proxiesApi
  ? {
      ...Object.fromEntries(
        API_PREFIXES.map((prefix) => [
          `${prefix}/**`,
          { proxy: { to: `${new URL(prefix, apiOrigin).href}/**` } },
        ])
      ),
      [`${LEDGER_PATH}/**`]: { proxy: false as const },
    }
  : {};
const ledgerRoute = { src: `^${LEDGER_PATH}/` };

const SERVER_ROOTS = [...API_PREFIXES, "/mcp", "/.well-known"];
const toSite = (path: string) => ({
  redirect: { to: `${SITE_ORIGIN}${path}`, statusCode: 307 },
});
const demoRules = {
  "/**": { headers: { "x-robots-tag": "noindex" } },
  ...Object.fromEntries(
    SERVER_ROOTS.flatMap((root) => [
      [root, toSite(root)],
      [`${root}/**`, toSite(`${root}/**`)],
    ])
  ),
};

const HANDOFF_MODULES = [
  "./src/routes/__root.tsx",
  "./src/routes/desktop/*.tsx",
  "./src/components/desktop/*.{ts,tsx}",
];

const CACHE_SHAPES = ["../../packages/schema/src", "./src/data/device-cache"];

const cacheVersion = () => {
  const hash = createHash("sha256");
  for (const dir of CACHE_SHAPES.map((path) =>
    fileURLToPath(new URL(path, import.meta.url))
  )) {
    for (const file of readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((name) => !TEST_FILE.test(name))
      .toSorted()) {
      const path = join(dir, file);
      if (statSync(path).isFile()) {
        hash.update(file).update(readFileSync(path));
      }
    }
  }
  return hash.digest("hex").slice(0, 16);
};

export default defineConfig(({ command }) => ({
  define: {
    "import.meta.env.VITE_CACHE_VERSION": JSON.stringify(cacheVersion()),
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
    previewAuth(),
    tailwindcss(),
    tanstackStart(desktop ? { spa: { enabled: true } } : {}),
    nitro({
      compressPublicAssets: !desktop,
      routeRules: demoSite ? demoRules : apiRewrites,
      ...(proxiesApi
        ? {
            vercel: {
              config: {
                version: 3,
                routes: [ledgerRoute, ...crawlerRewrites(apiOrigin)],
              },
            },
          }
        : {}),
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
