import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { Sidebar } from "@avazal/ui/components/ui/sidebar/sidebar";
import { useQuery } from "@tanstack/react-query";
import { useState, useSyncExternalStore } from "react";
import { isUsable } from "@/agents/agent-labels";
import { credentialsQuery, runsQuery } from "@/agents/agents-queries";
import { AgentsEmpty } from "@/components/agents/agents-empty";
import { AgentsHome } from "@/components/agents/agents-home";
import { AgentsTabBar } from "@/components/agents/agents-tab-bar";
import { RunPanel } from "@/components/agents/run-panel";
import { AgentsSidebar } from "@/components/agents/sidebar/agents-sidebar";
import { MailUiProvider } from "@/components/mail/shell/mail-ui-provider";
import { SettingsCommands } from "@/components/settings/layout/settings-commands";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { AppPanel } from "@/components/shell/app-panel";
import { AppSidebarProvider } from "@/components/shell/app-sidebar-provider";
import { WorkspaceRail } from "@/components/shell/rail/workspace-rail";
import { useShortcutCommand } from "@/keyboard/use-command-keys";
import { usePaneId } from "@/panes/pane-context";
import { useEnsureTab } from "@/tabs/navigation/use-ensure-tab";
import { AGENTS_HOME_TAB } from "@/tabs/store/tab-schema";
import { openInNewTab } from "@/tabs/store/tab-store";

const WIDE = "(min-width: 1024px)";

const subscribeWide = (notify: () => void) => {
  const media = window.matchMedia(WIDE);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};

const wideSnapshot = () => window.matchMedia(WIDE).matches;
const narrowSnapshot = () => false;

export function AgentsScreen({
  agent = null,
  live = true,
  onSelect,
  selectedId,
  user,
}: {
  readonly agent?: string | null;
  readonly live?: boolean;
  readonly onSelect: (id: AgentRunId | null) => void;
  readonly selectedId: AgentRunId | null;
  readonly user: SidebarUserInfo | null;
}) {
  const runs = useQuery(runsQuery());
  const credentialsLoad = useQuery(credentialsQuery());
  const credentials = credentialsLoad.data ?? [];
  const inPane = usePaneId() !== null;
  const wide = useSyncExternalStore(
    subscribeWide,
    wideSnapshot,
    narrowSnapshot
  );
  const defaultPaneOpen = !inPane && wide;
  const [paneOverride, setPaneOverride] = useState<boolean | null>(null);
  const paneOpen = paneOverride ?? defaultPaneOpen;
  const [draft, setDraft] = useState({ prompt: "", version: 0 });
  const ready = credentials.some(isUsable);
  const openNewRun = () => {
    onSelect(null);
    document
      .querySelector<HTMLTextAreaElement>(
        '[aria-label="New run composer"] textarea'
      )
      ?.focus();
  };
  const editPrompt = (prompt: string) => {
    setDraft((current) => ({ prompt, version: current.version + 1 }));
    onSelect(null);
  };
  useEnsureTab(AGENTS_HOME_TAB, openInNewTab);
  useShortcutCommand("agents.newRun", openNewRun, { disabled: !ready });
  const home =
    credentialsLoad.isSuccess && !ready ? (
      <AgentsEmpty />
    ) : (
      <AgentsHome
        key={draft.version}
        onStarted={(run) => onSelect(run.id)}
        prompt={draft.prompt}
      />
    );
  return (
    <MailUiProvider>
      <SettingsCommands>
        <AppSidebarProvider>
          <Sidebar>
            <div className="flex h-full">
              <WorkspaceRail active="agents" user={user} />
              <AgentsSidebar
                agent={agent}
                agents={credentials.length}
                canStart={ready}
                onNewRun={openNewRun}
                onSelect={onSelect}
                runs={runs}
                selectedId={selectedId}
                toFix={
                  credentials.filter(
                    (credential) => credential.status === "broken"
                  ).length
                }
              />
            </div>
          </Sidebar>
          <AppPanel bar={<AgentsTabBar />}>
            {selectedId === null ? (
              home
            ) : (
              <RunPanel
                credentials={credentials}
                key={selectedId}
                live={live}
                onEditPrompt={editPrompt}
                onStarted={(run) => onSelect(run.id)}
                onTogglePane={() =>
                  setPaneOverride((open) => !(open ?? defaultPaneOpen))
                }
                paneOpen={paneOpen}
                runId={selectedId}
              />
            )}
          </AppPanel>
        </AppSidebarProvider>
      </SettingsCommands>
    </MailUiProvider>
  );
}
