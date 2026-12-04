import { Generator, getConfig } from "@tanstack/router-generator";

const root = new URL("..", import.meta.url).pathname;
const config = getConfig({
  routesDirectory: `${root}src/routes`,
  generatedRouteTree: `${root}src/routeTree.gen.ts`,
});

await new Generator({ config, root }).run();
