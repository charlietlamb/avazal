import { defineHandler } from "nitro/h3";
import { proxyToServer } from "../lib/server/proxy";

// Nitro's dev server serves `Sec-Fetch-Dest: image` requests as static assets
// unless a Nitro route claims them, so the image proxy needs its own handler.
export default defineHandler((event) => proxyToServer({ request: event.req }));
