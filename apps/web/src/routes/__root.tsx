/// <reference types="vite/client" />
import { createRootRoute } from "@tanstack/react-router";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "@fontsource-variable/fraunces";
import { RouteError } from "@/components/errors/route-error";
import { RouteNotFound } from "@/components/errors/route-not-found";
import { RootDocument } from "@/components/layout/root-document";
import "../styles/globals.css";

export const Route = createRootRoute({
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
    links: [{ rel: "icon", type: "image/svg+xml", href: "/favicon.svg" }],
  }),
  shellComponent: RootDocument,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});
