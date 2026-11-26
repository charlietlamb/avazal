import { Tabs } from "@avazal/ui/components/tabs/tabs";
import {
  COMMAND_MENU_APPS,
  commandMenuAppIcon,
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
      className="shrink-0 px-4 shadow-[inset_0_-1px_0_var(--hairline)]"
      size="sm"
      variant="underline"
    >
      {apps.map((candidate) => {
        const Icon = commandMenuAppIcon(candidate);
        return (
          <Tabs.Tab
            active={candidate === app}
            key={candidate}
            onClick={() => onAppChange(candidate)}
            onMouseDown={(event) => event.preventDefault()}
            tabIndex={-1}
            type="button"
          >
            <Icon />
            <Tabs.Label>{commandMenuAppLabel(candidate)}</Tabs.Label>
          </Tabs.Tab>
        );
      })}
    </Tabs>
  );
}
