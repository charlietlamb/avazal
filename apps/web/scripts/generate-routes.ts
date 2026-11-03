import { resolveConfig } from "vite";

await resolveConfig({ root: new URL("..", import.meta.url).pathname }, "serve");
process.exit(0);
