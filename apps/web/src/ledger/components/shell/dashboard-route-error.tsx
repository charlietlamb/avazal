import type { ErrorComponentProps } from "@tanstack/react-router";
import type { Glyph } from "@/ledger/components/icon/glyph";
import { PaneError } from "@/ledger/components/pane-empty/pane-error";
import { Panel } from "@/ledger/components/panel/panel";

export function DashboardRouteError({
  error,
  reset,
  glyph,
  noun,
}: ErrorComponentProps & {
  readonly glyph: Glyph;
  readonly noun: string;
}) {
  return (
    <Panel>
      <Panel.Header title="Unavailable" />
      <PaneError error={error} glyph={glyph} noun={noun} reset={reset} />
    </Panel>
  );
}
