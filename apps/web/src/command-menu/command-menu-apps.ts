import {
  CalendarBlankIcon,
  ChatsCircleIcon,
  EnvelopeSimpleIcon,
  FileTextIcon,
  SquaresFourIcon,
} from "@phosphor-icons/react";
import type { ComponentType } from "react";
import type { CommandMenuApp } from "@/command-menu/command-menu-types";
import { AgentsIcon } from "@/components/icons/agents-icon";
import type { RailSpace } from "@/components/shell/rail/rail-spaces";

export type CommandMenuAppIcon = ComponentType<{ readonly className?: string }>;

export const COMMAND_MENU_APPS: readonly CommandMenuApp[] = [
  "all",
  "chat",
  "mail",
  "calendar",
  "files",
  "agents",
];

const APP_LABEL: Readonly<Record<CommandMenuApp, string>> = {
  all: "All",
  chat: "Slack",
  mail: "Email",
  calendar: "Calendar",
  files: "Files",
  agents: "Agents",
};

const APP_ICON: Readonly<Record<CommandMenuApp, CommandMenuAppIcon>> = {
  all: SquaresFourIcon,
  chat: ChatsCircleIcon,
  mail: EnvelopeSimpleIcon,
  calendar: CalendarBlankIcon,
  files: FileTextIcon,
  agents: AgentsIcon,
};

const APP_NAMES: readonly (readonly [RailSpace, readonly string[]])[] = [
  ["chat", ["slack", "chat"]],
  ["mail", ["email", "mail", "inbox"]],
  ["calendar", ["calendar"]],
  ["files", ["files"]],
  ["agents", ["agents", "devin", "capy"]],
];

const MIN_APP_QUERY = 3;

export const commandMenuAppLabel = (app: CommandMenuApp) => APP_LABEL[app];

export const commandMenuAppIcon = (app: CommandMenuApp) => APP_ICON[app];

/* "sla" or "email" names an app, so that app's commands lead the results. */
export const appNamedBy = (query: string): RailSpace | null => {
  const text = query.trim().toLowerCase();
  if (text.length < MIN_APP_QUERY) {
    return null;
  }
  return (
    APP_NAMES.find(([, names]) =>
      names.some((name) => name.startsWith(text))
    )?.[0] ?? null
  );
};
