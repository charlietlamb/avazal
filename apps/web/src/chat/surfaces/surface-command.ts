import {
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import type { SurfaceCreate } from "@avazal/schema/chat/surfaces";
import type { SlackCommand } from "@avazal/schema/desktop/slack/slack-command-requests";

const UNTITLED = "Untitled";

const COMMAND = /^\/canvas(?:\s+([\s\S]*))?$/i;

const SURFACE_COMMANDS: readonly SlackCommand[] = [
  {
    name: "/canvas",
    usage: "[title]",
    description: "Create a canvas in this channel",
    app: null,
  },
];

export const withSurfaceCommands = (
  commands: readonly SlackCommand[],
  enabled: boolean
): readonly SlackCommand[] =>
  enabled
    ? [
        ...SURFACE_COMMANDS,
        ...commands.filter(
          (command) =>
            !SURFACE_COMMANDS.some((own) => own.name === command.name)
        ),
      ]
    : commands;

export const surfaceCommandOf = (content: RichText): SurfaceCreate | null => {
  const match = COMMAND.exec(plainText(content).trim());
  return match === null
    ? null
    : { _tag: "Canvas", title: match[1]?.trim() || UNTITLED };
};
