import type {
  ChatCapabilities,
  ConversationTab,
  Workspace,
} from "@avazal/schema/chat/chat";
import {
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import type { CreatedSurface } from "@avazal/schema/chat/surfaces";
import type { SlackCommand } from "@avazal/schema/desktop/slack/slack-command-requests";

export type SurfaceKind = CreatedSurface["kind"];

export interface SurfaceIntent {
  readonly kind: SurfaceKind;
  readonly title: string;
}

export interface SurfaceOption {
  readonly kind: SurfaceKind;
  readonly limit: string | null;
}

const UNTITLED = "Untitled";

const COMMAND = /^\/(canvas|list)(?:\s+([\s\S]*))?$/i;

const SURFACE_COMMANDS: Readonly<Record<SurfaceKind, SlackCommand>> = {
  canvas: {
    name: "/canvas",
    usage: "[title]",
    description: "Create a canvas in this channel",
    app: null,
  },
  list: {
    name: "/list",
    usage: "[title]",
    description: "Create a list in this channel",
    app: null,
  },
};

export const surfaceKinds = (
  capabilities: Pick<ChatCapabilities, "canvases" | "lists"> | null,
  threadRootId: string | null
): readonly SurfaceKind[] =>
  threadRootId === null && capabilities !== null
    ? (["canvas", "list"] as const).filter((kind) =>
        kind === "canvas" ? capabilities.canvases : capabilities.lists
      )
    : [];

export const surfaceLimit = (
  kind: SurfaceKind,
  plan: Workspace["plan"],
  tabs: readonly ConversationTab[]
): string | null => {
  if (plan !== "free") {
    return null;
  }
  if (kind === "list") {
    return "Lists need a paid Slack plan";
  }
  return tabs.some((tab) => tab.kind === "canvas")
    ? "Slack's free plan allows one canvas per channel"
    : null;
};

export const withSurfaceCommands = (
  commands: readonly SlackCommand[],
  kinds: readonly SurfaceKind[]
): readonly SlackCommand[] => {
  const own = kinds.map((kind) => SURFACE_COMMANDS[kind]);
  return [
    ...own,
    ...commands.filter(
      (command) => !own.some((surface) => surface.name === command.name)
    ),
  ];
};

export const surfaceCommandOf = (
  content: RichText,
  kinds: readonly SurfaceKind[]
): SurfaceIntent | null => {
  const match = COMMAND.exec(plainText(content).trim());
  const kind = kinds.find((each) => each === match?.[1]?.toLowerCase());
  return kind === undefined
    ? null
    : { kind, title: match?.[2]?.trim() || UNTITLED };
};
