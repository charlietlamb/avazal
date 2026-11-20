import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { PALETTE_TAB, PALETTE_TAB_ACTIVE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import {
  COMMAND_MENU_APPS,
  commandMenuAppLabel,
} from "@/command-menu/command-menu-apps";
import type { CommandMenuApp } from "@/command-menu/command-menu-types";
import {
  appShown,
  type FeatureSwitches,
  useWorkspaceFeatures,
} from "@/workspace-features/use-workspace-features";

export const commandMenuApps = (features: FeatureSwitches) =>
  COMMAND_MENU_APPS.filter((app) => appShown(features, app));

export const stepCommandMenuApp = (
  apps: readonly CommandMenuApp[],
  app: CommandMenuApp,
  step: 1 | -1
) => {
  const count = apps.length;
  const index = apps.indexOf(app);
  return apps[(index + step + count) % count] ?? "all";
};

export function CommandMenuTabs({
  app,
  onAppChange,
}: {
  readonly app: CommandMenuApp;
  readonly onAppChange: (app: CommandMenuApp) => void;
}) {
  const apps = commandMenuApps(useWorkspaceFeatures());
  return (
    <Tabs
      aria-label="Filter by app"
      className="shrink-0 px-1.5 pt-1.5"
      size="md"
      variant="pill"
    >
      {apps.map((candidate) => (
        <Tabs.Tab
          active={candidate === app}
          className={cn(PALETTE_TAB, candidate === app && PALETTE_TAB_ACTIVE)}
          key={candidate}
          onClick={() => onAppChange(candidate)}
          onMouseDown={(event) => event.preventDefault()}
          tabIndex={-1}
          type="button"
        >
          <Tabs.Label>{commandMenuAppLabel(candidate)}</Tabs.Label>
        </Tabs.Tab>
      ))}
    </Tabs>
  );
}
