import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useLocation } from "@tanstack/react-router";
import { Panel } from "@/ledger/components/panel/panel";
import {
  BOARDS,
  WORKSPACE_SETTINGS,
} from "@/ledger/components/shell/dashboard-pages";

const TITLES = new Map<string, string>([
  ...[...BOARDS, ...WORKSPACE_SETTINGS].map(
    ({ to, label }) => [to, label] as const
  ),
  ["/settings/profile", "Profile"],
]);

export function PanelPending() {
  const title = useLocation({
    select: ({ pathname }) => TITLES.get(pathname),
  });
  return (
    <Panel aria-busy="true">
      <Panel.Header>
        <SkeletonScope loading={title === undefined}>
          <Panel.Title>{title ?? "Loading"}</Panel.Title>
        </SkeletonScope>
      </Panel.Header>
    </Panel>
  );
}
