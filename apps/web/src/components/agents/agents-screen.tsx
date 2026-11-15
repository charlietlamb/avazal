import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { PanelToaster } from "@avazal/ui/components/toast/sonner";
import { Sidebar } from "@avazal/ui/components/ui/sidebar/sidebar";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { isUsable } from "@/agents/agent-labels";
import { credentialsQuery, runsQuery } from "@/agents/agents-queries";
import { CONNECTABLE } from "@/chat/connect/provider-display";
import { AgentsEmpty } from "@/components/agents/agents-empty";
import { AgentsTabBar } from "@/components/agents/agents-tab-bar";
import { NewRunDialog } from "@/components/agents/new-run/new-run-dialog";
import { RunPanel } from "@/components/agents/run-panel";
import { AgentsSidebar } from "@/components/agents/sidebar/agents-sidebar";
import { MailUiProvider } from "@/components/mail/shell/mail-ui-provider";
import { MailAccountMenu } from "@/components/mail/sidebar/mail-account-menu";
import { SettingsCommands } from "@/components/settings/layout/settings-commands";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { AppPanel } from "@/components/shell/app-panel";
import { AppSidebarProvider } from "@/components/shell/app-sidebar-provider";
import { APP_SIDEBAR_STYLE } from "@/components/shell/app-sidebar-style";
import { AppRail } from "@/components/shell/rail/app-rail";
import { useShortcutCommand } from "@/keyboard/use-command-keys";
import { usePaneId } from "@/panes/pane-context";
import { useEnsureTab } from "@/tabs/navigation/use-ensure-tab";
import { AGENTS_HOME_TAB } from "@/tabs/store/tab-schema";
import { openInNewTab } from "@/tabs/store/tab-store";

const WIDE = "(min-width: 1024px)";

export function AgentsScreen({
  live = true,
  onSelect,
  selectedId,
  user,
}: {
  readonly live?: boolean;
  readonly onSelect: (id: AgentRunId | null) => void;
  readonly selectedId: AgentRunId | null;
  readonly user: SidebarUserInfo | null;
}) {
  const runs = useQuery(runsQuery()).data ?? [];
  const credentials = useQuery(credentialsQuery()).data ?? [];
  const inPane = usePaneId() !== null;
  const [paneOpen, setPaneOpen] = useState(
    () => !inPane && matchMedia(WIDE).matches
  );
  const [newRun, setNewRun] = useState(false);
  const ready = credentials.some(isUsable);
  const openNewRun = () => setNewRun(true);
  useEnsureTab(AGENTS_HOME_TAB, openInNewTab);
  useShortcutCommand("agents.newRun", openNewRun, { disabled: !ready });
  return (
    <MailUiProvider>
      <SettingsCommands>
        <AppSidebarProvider
          className="h-svh min-h-0 bg-background text-xs"
          style={APP_SIDEBAR_STYLE}
        >
          <Sidebar>
            <div className="flex h-full">
              <AppRail
                account={<MailAccountMenu user={user} />}
                active="agents"
                now={new Date()}
                plus={null}
                provider={CONNECTABLE}
              />
              <AgentsSidebar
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
          <AppPanel
            bar={
              <AgentsTabBar
                onTogglePane={() => setPaneOpen((open) => !open)}
                paneOpen={paneOpen}
              />
            }
            overlay={<PanelToaster />}
          >
            {selectedId === null ? (
              <AgentsEmpty connected={ready} onNewRun={openNewRun} />
            ) : (
              <RunPanel
                credentials={credentials}
                key={selectedId}
                live={live}
                paneOpen={paneOpen}
                runId={selectedId}
              />
            )}
          </AppPanel>
        </AppSidebarProvider>
        <NewRunDialog
          onClose={() => setNewRun(false)}
          onStarted={(run) => {
            setNewRun(false);
            onSelect(run.id);
          }}
          open={newRun}
        />
      </SettingsCommands>
    </MailUiProvider>
  );
}
