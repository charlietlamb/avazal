import { openExternal } from "@/components/agents/run-menu";
import { desktop } from "@/lib/desktop/desktop";

const webOrigin = () =>
  desktop === null
    ? Promise.resolve(window.location.origin)
    : desktop.read("webUrl");

export const webLink = async (path: string) =>
  new URL(path, await webOrigin()).href;

export const openInBrowser = async (path: string) =>
  openExternal(await webLink(path));
