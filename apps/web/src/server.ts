import start, { createServerEntry } from "@tanstack/react-start/server-entry";
import { discoveryLinks } from "./lib/site/home-head";
import { discoveryCatalogResponse } from "./server/discovery-catalog";
import { legacyRedirectResponse } from "./server/legacy-redirect";
import {
  isReadRequest,
  negotiatePublicMarkdown,
} from "./server/public-markdown";

export default createServerEntry({
  async fetch(request, ...options) {
    const moved = legacyRedirectResponse(request);
    if (moved) {
      return moved;
    }
    const discovery = discoveryCatalogResponse(request);
    if (discovery) {
      return discovery;
    }
    if (!isReadRequest(request)) {
      return start.fetch(request, ...options);
    }

    const path = new URL(request.url).pathname;
    const response = await negotiatePublicMarkdown(request, path, (incoming) =>
      start.fetch(incoming, ...options)
    );
    if (path === "/") {
      for (const { href, rel, type } of discoveryLinks) {
        response.headers.append(
          "Link",
          `<${href}>; rel="${rel}"${type ? `; type="${type}"` : ""}`
        );
      }
    }
    return response;
  },
});
