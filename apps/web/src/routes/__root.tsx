/// <reference types="vite/client" />
import { THEME_BOOT_SCRIPT } from "@avazal/ui/lib/theme/themes";
import { createRootRouteWithContext } from "@tanstack/react-router";
import "@fontsource-variable/fraunces";
import { RouteError } from "@/components/errors/route-error";
import { RouteNotFound } from "@/components/errors/route-not-found";
import { RootDocument } from "@/components/layout/root-document";
import { FONT_FACES, FONT_PRELOADS } from "@/lib/fonts";
import { reloadOnStaleChunk } from "@/lib/stale-chunk-reload";
import "../styles/globals.css";

if (typeof window !== "undefined") {
  reloadOnStaleChunk(window);
}

export const Route = createRootRouteWithContext<{
  isInitialLoad: () => boolean;
}>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Avazal" },
      {
        name: "description",
        content:
          "Agentic email for Gmail. Avazal sorts your inbox, drafts replies in your voice and sends only what you approve.",
      },
    ],
    links: [
      ...FONT_PRELOADS,
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
    ],
    scripts: [{ children: THEME_BOOT_SCRIPT }],
    styles: [{ children: FONT_FACES }],
  }),
  shellComponent: RootDocument,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});
