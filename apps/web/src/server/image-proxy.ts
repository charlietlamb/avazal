import { defineHandler } from "nitro/h3";
import { proxyToServer } from "../lib/server/proxy";

export default defineHandler((event) => proxyToServer({ request: event.req }));
