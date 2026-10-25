export type FileLinkIntent = "open" | "download";

export type FileLinkAttributes =
  | { readonly rel: "noreferrer"; readonly target: "_blank" }
  | { readonly download: string };

export const fileLinkAttributes = (
  intent: FileLinkIntent,
  name: string
): FileLinkAttributes =>
  intent === "download"
    ? { download: name }
    : { rel: "noreferrer", target: "_blank" };
