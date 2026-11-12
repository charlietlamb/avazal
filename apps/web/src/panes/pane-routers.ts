import type { AnyRouter } from "@tanstack/react-router";

type PaneRouterFactory = (href: string) => AnyRouter;

let factory: PaneRouterFactory | null = null;
let main: AnyRouter | null = null;
const routers = new Map<string, AnyRouter>();

/* Set by getRouter so this module never imports the route tree (which imports it back). */
export const registerPaneRouters = (
  window: AnyRouter,
  create: PaneRouterFactory
) => {
  main = window;
  factory = create;
};

export const mainRouter = () => main;

/* Cached per pane so moving a pane to another column keeps its history. */
export const paneRouterFor = (id: string, href: string): AnyRouter => {
  const known = routers.get(id);
  if (known !== undefined) {
    return known;
  }
  if (factory === null) {
    throw new Error("Pane routers need getRouter to run first");
  }
  const router = factory(href);
  routers.set(id, router);
  return router;
};

export const forgetPaneRouter = (id: string) => {
  routers.delete(id);
};
