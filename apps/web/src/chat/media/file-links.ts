import { desktop } from "@/lib/desktop/desktop";

export type FileLinkIntent = "open" | "download";

export type FileLinkAttributes =
  | { readonly rel: "noreferrer"; readonly target: "_blank" }
  | { readonly download: string };

export const fileLinkAttributes = (
  intent: FileLinkIntent,
  name: string,
  inDesktopApp = desktop !== null
): FileLinkAttributes =>
  intent === "download" || inDesktopApp
    ? { download: name }
    : { rel: "noreferrer", target: "_blank" };
