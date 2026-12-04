const TOOLSETS = ["workflow", "operations"] as const;
export type ToolsetName = (typeof TOOLSETS)[number];

export const toolsetOf = (url: URL): ToolsetName =>
  TOOLSETS.find((name) => name === url.searchParams.get("tools")) ?? "workflow";
