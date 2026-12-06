import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { createServer } from "vite";

const TRAILING_SLASH = /\/$/;

export const startReference = async () => {
  const server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL(".", import.meta.url)),
    cacheDir: fileURLToPath(
      new URL("../../../node_modules/.vite-reference", import.meta.url)
    ),
    logLevel: "error",
    server: { host: "127.0.0.1", port: 0 },
    plugins: [tailwindcss()],
  });
  await server.listen();
  const origin =
    server.resolvedUrls?.local[0]?.replace(TRAILING_SLASH, "") ?? "";
  return { origin, close: () => server.close() };
};
