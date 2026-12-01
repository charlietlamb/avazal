import { TableToolbarMoreFace } from "@avazal/ui/components/table-toolbar/table-toolbar-more-face";
import { TableToolbarTabsMore } from "@avazal/ui/components/table-toolbar/table-toolbar-tabs-more";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { useTabFit } from "@avazal/ui/hooks/use-tab-fit";
import { useDesign } from "@avazal/ui/lib/table-toolbar/table-toolbar-context";

const STEPS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
};

export interface ToolbarTab {
  readonly id: string;
  readonly label: string;
}

/* Tabs that don't fit beside the tools fold into More, keeping the open tab in the row. */
export function TableToolbarTabs({
  active,
  counts,
  onChange,
  tabs,
}: {
  readonly active: string;
  readonly counts: ReadonlyMap<string, number> | null;
  readonly onChange: (tabId: string) => void;
  readonly tabs: readonly ToolbarTab[];
}) {
  const design = useDesign("view");
  const entries = tabs.map((tab) => ({ key: tab.id, label: tab.label }));
  const countOf = (id: string) => counts?.get(id) ?? "";
  const fit = useTabFit(
    entries,
    active,
    entries
      .map((tab) => `${tab.key}\u0000${tab.label}\u0000${countOf(tab.key)}`)
      .join("\n")
  );
  const step = (key: string) => {
    const at = entries.findIndex((tab) => tab.key === active);
    const next =
      STEPS[key] === undefined ? undefined : entries[at + (STEPS[key] ?? 0)];
    if (next !== undefined) {
      onChange(next.key);
    }
  };
  return (
    <div className="relative flex min-w-0 flex-1 items-center overflow-hidden">
      <Tabs
        aria-label="Views"
        className="min-w-0 flex-1 overflow-hidden"
        onKeyDown={(event) => {
          if (STEPS[event.key] !== undefined) {
            event.preventDefault();
            step(event.key);
          }
        }}
        ref={fit.nav}
        render={<div />}
        role="tablist"
        size="md"
        variant="toolbar"
      >
        {fit.row.inline.map((tab) => (
          <Tabs.Tab
            active={tab.key === active}
            data-design={design}
            key={tab.key}
            onClick={() => onChange(tab.key)}
            role="tab"
          >
            {tab.label}
            <Tabs.Count>{countOf(tab.key)}</Tabs.Count>
          </Tabs.Tab>
        ))}
        {fit.row.overflow.length === 0 ? null : (
          <TableToolbarTabsMore
            countOf={countOf}
            onChange={onChange}
            tabs={fit.row.overflow}
          />
        )}
      </Tabs>
      <Tabs
        aria-hidden="true"
        className="pointer-events-none invisible absolute top-0 left-0 w-max"
        inert
        ref={fit.ruler}
        render={<div />}
        size="md"
        variant="toolbar"
      >
        {entries.map((tab) => (
          <Tabs.Tab
            active={false}
            data-tab-key={tab.key}
            key={tab.key}
            render={<span />}
          >
            {tab.label}
            <Tabs.Count>{countOf(tab.key)}</Tabs.Count>
          </Tabs.Tab>
        ))}
        <Tabs.Tab active={false} data-tab-more="" render={<span />}>
          <TableToolbarMoreFace />
        </Tabs.Tab>
      </Tabs>
    </div>
  );
}
