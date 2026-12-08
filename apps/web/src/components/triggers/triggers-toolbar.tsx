import { Button } from "@avazal/ui/components/buttons/button";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { PlusIcon } from "@phosphor-icons/react";
import type { ReactNode, Ref } from "react";
import { Segmented } from "@/ledger/components/controls/segmented";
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
  runsTabRef,
  view,
}: {
  readonly counts: Readonly<Record<View, number | "">>;
  readonly leading: ReactNode;
  readonly onCompose: () => void;
  readonly onView: (view: View) => void;
  readonly runsTabRef: Ref<HTMLButtonElement>;
  readonly view: View;
}) {
  const { layout } = useTriggersBackend();
  if (layout === "dialog") {
    return (
      <div className="flex h-7 shrink-0 items-center justify-end gap-2">
        {view === "triggers" ? leading : null}
        <Segmented
          aria-label="Triggers views"
          onValueChange={onView}
          options={VIEWS}
          value={view}
        />
        <Button
          className="h-7 shrink-0 gap-1.5 pr-3 pl-2.5"
          onClick={onCompose}
          size="mail"
          variant="brand"
        >
          <PlusIcon className="size-3.5" weight="bold" />
          New trigger
        </Button>
      </div>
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
          render={<button ref={runsTabRef} type="button" />}
          role="tab"
        >
          Runs
          <Tabs.Count>{counts.runs}</Tabs.Count>
        </Tabs.Tab>
      </Tabs>
    </div>
  );
}
