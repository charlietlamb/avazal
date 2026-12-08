import type { AnyRouter } from "@tanstack/react-router";
import { Data } from "effect";

class PaneRouterNotRegistered extends Data.TaggedError(
  "PaneRouterNotRegistered"
)<{
  readonly message: string;
}> {}

type PaneRouterFactory = (href: string) => AnyRouter;

let factory: PaneRouterFactory | null = null;
let main: AnyRouter | null = null;
const routers = new Map<string, AnyRouter>();

export const registerPaneRouters = (
  window: AnyRouter,
  create: PaneRouterFactory
) => {
  main = window;
  factory = create;
};

export const mainRouter = () => main;

export const paneRouterFor = (id: string, href: string): AnyRouter => {
  const known = routers.get(id);
  if (known !== undefined) {
    return known;
  }
  if (factory === null) {
    throw new PaneRouterNotRegistered({
      message: "Pane routers need getRouter to run first",
    });
  }
  const router = factory(href);
  routers.set(id, router);
  return router;
};

export const forgetPaneRouter = (id: string) => {
  routers.delete(id);
};
