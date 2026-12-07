import type { ErrorComponentProps } from "@tanstack/react-router";
import type { Glyph } from "@/ledger/components/icon/glyph";
import { PaneError } from "@/ledger/components/pane-empty/pane-error";
import { Panel } from "@/ledger/components/panel/panel";

export function DashboardRouteError({
  error,
  reset,
  glyph,
  noun,
  section,
}: ErrorComponentProps & {
  readonly glyph: Glyph;
  readonly noun: string;
  readonly section: string;
}) {
  return (
    <Panel>
      <Panel.Header>
        <Panel.Title>{section}</Panel.Title>
      </Panel.Header>
      <PaneError error={error} glyph={glyph} noun={noun} reset={reset} />
    </Panel>
  );
}
