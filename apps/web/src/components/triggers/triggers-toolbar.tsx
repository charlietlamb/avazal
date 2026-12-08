import { Tabs } from "@avazal/ui/components/tabs/tabs";
import type { ReactNode, RefObject } from "react";
import { Button } from "@/ledger/components/controls/button";
import { Segmented } from "@/ledger/components/controls/segmented";
import { plusGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Toolbar } from "@/ledger/components/toolbar/toolbar";
import { useTriggersBackend } from "@/triggers/triggers-backend";

type View = "triggers" | "runs";

const VIEWS = [
  { label: "Triggers", value: "triggers" },
  { label: "Runs", value: "runs" },
] as const;

export function TriggersToolbar({
  counts,
  leading,
  onCompose,
  onView,
  runsViewRef,
  view,
}: {
  readonly counts: Readonly<Record<View, number | "">>;
  readonly leading: ReactNode;
  readonly onCompose: () => void;
  readonly onView: (view: View) => void;
  readonly runsViewRef: RefObject<HTMLElement | null>;
  readonly view: View;
}) {
  const { layout } = useTriggersBackend();
  if (layout === "dialog") {
    return (
      <Toolbar
        aria-label="Trigger controls"
        className="h-auto min-h-14 flex-wrap gap-y-2 px-0 py-2"
        data-design="triggers-toolbar"
      >
        {leading}
        <div className="ml-auto flex items-center gap-2">
          <Segmented
            aria-label="Triggers views"
            className="[&_[role=radio]:focus-visible]:inset-ring [&_[role=radio]:focus-visible]:inset-ring-ink-muted"
            onValueChange={onView}
            options={[VIEWS[0], { ...VIEWS[1], ref: runsViewRef }]}
            value={view}
          />
          <Button onClick={onCompose} variant="primary">
            <Icon glyph={plusGlyph} size={12} />
            New trigger
          </Button>
        </div>
      </Toolbar>
    );
  }
  return (
    <div className="flex h-7 shrink-0 items-center gap-1.5">
      <Tabs
        aria-label="Triggers views"
        className="flex-1"
        render={<div />}
        role="tablist"
        size="md"
        variant="toolbar"
      >
        <Tabs.Tab
          active={view === "triggers"}
          onClick={() => onView("triggers")}
          role="tab"
        >
          Triggers
          <Tabs.Count>{counts.triggers}</Tabs.Count>
        </Tabs.Tab>
        <Tabs.Tab
          active={view === "runs"}
          onClick={() => onView("runs")}
          render={
            <button
              ref={(element) => {
                runsViewRef.current = element;
              }}
              type="button"
            />
          }
          role="tab"
        >
          Runs
          <Tabs.Count>{counts.runs}</Tabs.Count>
        </Tabs.Tab>
      </Tabs>
    </div>
  );
}
