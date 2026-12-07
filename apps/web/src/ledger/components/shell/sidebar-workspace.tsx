import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useState } from "react";
import { useAccount } from "@/ledger/api/account-context";
import { showsSampleData } from "@/ledger/api/ledger";
import {
  chevronDownGlyph,
  searchGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Menu } from "@/ledger/components/menu/menu";
<<<<<<< HEAD
=======
import { CreateWorkspaceDialog } from "@/ledger/components/shell/create-workspace-dialog";
import { SidebarToggle } from "@/ledger/components/shell/sidebar-toggle";
>>>>>>> origin/main
import { useSidebarSession } from "@/ledger/components/shell/use-sidebar-session";
import { WorkspaceMenu } from "@/ledger/components/shell/workspace-menu";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { WorkspaceIcon } from "@/ledger/components/workspace-icon/workspace-icon";
import { setDashboardMenuOpen } from "@/ledger/features/command-menu/dashboard-menu-store";

const loadDialog = () =>
  import("@/ledger/components/shell/create-workspace-dialog");

const CreateWorkspaceDialog = lazy(() =>
  loadDialog().then((module) => ({ default: module.CreateWorkspaceDialog }))
);

export function SidebarWorkspace() {
  const { setOpenMobile } = useSidebar();
  const { session, loading } = useSidebarSession();
  const account = useAccount();
  const [creating, setCreating] = useState(false);
  const { data: workspaces } = useQuery({
    enabled: !showsSampleData,
    queryKey: ["ledger", "workspace-memberships"],
    queryFn: account.listWorkspaces,
  });
  return (
    <div className="flex h-10 shrink-0 items-center gap-0.5 px-0.5">
      <SkeletonScope loading={loading}>
        <Menu>
          <Menu.Trigger
            className="flex h-8 min-w-0 cursor-default items-center gap-2.25 rounded-[7px] px-1.5 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4 data-popup-open:bg-alpha-4"
            onPointerEnter={loadDialog}
          >
            <WorkspaceIcon logo={session.workspace.logo} size={20} />
            <TruncatedText className="font-semibold text-ink text-sm/5 tracking-[-0.01em]">
              {session.workspace.name}
            </TruncatedText>
            <Icon className="text-icon" glyph={chevronDownGlyph} size={12} />
          </Menu.Trigger>
          <WorkspaceMenu
            activeId={session.workspace.id}
            onCreate={() => setCreating(true)}
            workspaces={workspaces ?? [session.workspace]}
          />
        </Menu>
      </SkeletonScope>
      <DialogPresence value={creating || null}>
        {() => (
          <Suspense fallback={null}>
            <CreateWorkspaceDialog onClose={() => setCreating(false)} />
          </Suspense>
        )}
      </DialogPresence>
      <span className="grow basis-0" />
      <SidebarToggle />
      <button
        aria-label="Search"
        className="flex size-7 shrink-0 items-center justify-center rounded-[7px] text-icon outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
        onClick={() => {
          setOpenMobile(false);
          setDashboardMenuOpen(true);
        }}
        type="button"
      >
        <Icon glyph={searchGlyph} />
      </button>
    </div>
  );
}
