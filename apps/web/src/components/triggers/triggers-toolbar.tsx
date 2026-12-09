import { Tabs } from "@avazal/ui/components/tabs/tabs";
import type { RefObject } from "react";

type View = "triggers" | "runs";

export function TriggersToolbar({
  counts,
  onView,
  runsViewRef,
  view,
}: {
  readonly counts: Readonly<Record<View, number | "">>;
  readonly onView: (view: View) => void;
  readonly runsViewRef: RefObject<HTMLElement | null>;
  readonly view: View;
}) {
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
