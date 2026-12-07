import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useLocation } from "@tanstack/react-router";
import { Panel } from "@/ledger/components/panel/panel";
import { PendingRows } from "@/ledger/components/panel/pending-rows";
import { PendingToolbar } from "@/ledger/components/panel/pending-toolbar";
import {
  ACCOUNT_SETTINGS,
  BOARDS,
  WORKSPACE_SETTINGS,
} from "@/ledger/components/shell/dashboard-pages";
import { SettingsPending } from "@/ledger/features/settings/layout/settings-pending";

const TITLES = new Map<string, string>(
  [...BOARDS, ...ACCOUNT_SETTINGS, ...WORKSPACE_SETTINGS].map(
    ({ to, label }) => [to, label] as const
  )
);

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
  const title = TITLES.get(pathname);
  return (
    <Panel aria-busy="true">
      <Panel.Header>
        <SkeletonScope loading={title === undefined}>
          <Panel.Title>{title ?? "Loading"}</Panel.Title>
        </SkeletonScope>
      </Panel.Header>
      <SkeletonScope label={`Loading ${title ?? "page"}`}>
        <PendingBody pathname={pathname} />
      </SkeletonScope>
    </Panel>
  );
}
