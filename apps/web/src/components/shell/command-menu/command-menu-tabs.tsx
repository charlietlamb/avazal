import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { PALETTE_TAB, PALETTE_TAB_ACTIVE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import type { CommandMenuApp } from "@/command-menu/command-menu-types";

const COMMAND_MENU_APPS: readonly CommandMenuApp[] = [
  "all",
  "chat",
  "mail",
  "calendar",
  "files",
];

const APP_LABEL: Readonly<Record<CommandMenuApp, string>> = {
  all: "All",
  chat: "Slack",
  mail: "Email",
  calendar: "Calendar",
  files: "Files",
};

export const commandMenuAppLabel = (app: CommandMenuApp) => APP_LABEL[app];

export const stepCommandMenuApp = (app: CommandMenuApp, step: 1 | -1) => {
  const count = COMMAND_MENU_APPS.length;
  const index = COMMAND_MENU_APPS.indexOf(app);
  return COMMAND_MENU_APPS[(index + step + count) % count] ?? "all";
};

export function CommandMenuTabs({
  app,
  onAppChange,
}: {
  readonly app: CommandMenuApp;
  readonly onAppChange: (app: CommandMenuApp) => void;
}) {
  return (
    <Tabs
      aria-label="Filter by app"
      className="shrink-0 px-1.5 pt-1.5"
      size="md"
      variant="pill"
    >
      {COMMAND_MENU_APPS.map((candidate) => (
        <Tabs.Tab
          active={candidate === app}
          className={cn(PALETTE_TAB, candidate === app && PALETTE_TAB_ACTIVE)}
          key={candidate}
          onClick={() => onAppChange(candidate)}
          onMouseDown={(event) => event.preventDefault()}
          tabIndex={-1}
          type="button"
        >
          <Tabs.Label>{APP_LABEL[candidate]}</Tabs.Label>
        </Tabs.Tab>
      ))}
    </Tabs>
  );
}
