import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useLocation } from "@tanstack/react-router";
import { Panel } from "@/ledger/components/panel/panel";
import { PendingRows } from "@/ledger/components/panel/pending-rows";
import { PendingToolbar } from "@/ledger/components/panel/pending-toolbar";
import { BOARDS } from "@/ledger/components/shell/dashboard-pages";
import { SettingsPending } from "@/ledger/features/settings/layout/settings-pending";

const WITH_TOOLBAR = new Set<string>(
  BOARDS.filter(({ to }) => to !== "/inbox").map(({ to }) => to)
);

function PendingBody({ pathname }: { readonly pathname: string }) {
  if (pathname.startsWith("/settings")) {
    return <SettingsPending />;
  }
  return (
    <>
      {WITH_TOOLBAR.has(pathname) && <PendingToolbar />}
      <PendingRows />
    </>
  );
}

export function PanelPending() {
  const pathname = useLocation({ select: (location) => location.pathname });
  return (
    <Panel aria-busy="true">
      <Panel.Header />
      <SkeletonScope label="Loading page">
        <PendingBody pathname={pathname} />
      </SkeletonScope>
    </Panel>
  );
}
