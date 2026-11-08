import type { ReactNode } from "react";
import { fitTabRow, tabRow } from "@/chat/channels/conversation-tabs";
import { useTabFit } from "@/components/chat/tabs/use-tab-fit";
import {
  VIEW_TAB,
  ViewTabButton,
  ViewTabCount,
} from "@/components/tasks/views/view-tab-button";
import {
  ViewTabsMore,
  ViewTabsMoreFace,
} from "@/components/tasks/views/view-tabs-more";
import type { ViewTab } from "@/tasks/views/list-views";

const STEPS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
};

/* Views that don't fit beside the chips fold into More, keeping the open view in the row. */
export function ViewTabs({
  active,
  children,
  counts,
  onChange,
  tabs,
}: {
  readonly active: string;
  readonly children: ReactNode;
  readonly counts: ReadonlyMap<string, number> | null;
  readonly onChange: (tabId: string) => void;
  readonly tabs: readonly ViewTab[];
}) {
  const entries = tabs.map((tab) => ({ ...tab, key: tab.id }));
  const measured = useTabFit(
    entries
      .map(
        (tab) =>
          `${tab.key}\u0000${tab.label}\u0000${counts?.get(tab.key) ?? ""}`
      )
      .join("\n")
  );
  const row =
    measured.fit === null
      ? tabRow(entries, active)
      : fitTabRow(entries, active, measured.fit);
  const step = (key: string) => {
    const at = entries.findIndex((tab) => tab.key === active);
    const next =
      STEPS[key] === undefined ? undefined : entries[at + (STEPS[key] ?? 0)];
    if (next !== undefined) {
      onChange(next.key);
    }
  };
  return (
    <div className="relative flex min-w-0 flex-1 items-center">
      <div
        aria-label="Views"
        className="flex min-w-0 flex-1 items-center gap-0.5 overflow-hidden"
        onKeyDown={(event) => {
          if (STEPS[event.key] !== undefined) {
            event.preventDefault();
            step(event.key);
          }
        }}
        ref={measured.nav}
        role="tablist"
      >
        {row.inline.map((tab) => (
          <ViewTabButton
            data-design="todo-view"
            key={tab.key}
            onClick={() => onChange(tab.key)}
            selected={tab.key === active}
          >
            {tab.label}
            <ViewTabCount count={counts?.get(tab.key) ?? null} />
          </ViewTabButton>
        ))}
        {row.overflow.length === 0 ? null : (
          <ViewTabsMore
            counts={counts}
            onChange={onChange}
            tabs={row.overflow}
          />
        )}
        <span
          className="flex min-w-0 shrink-0 empty:hidden"
          ref={measured.trailing}
        >
          {children}
        </span>
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none invisible absolute top-0 left-0 flex w-max gap-0.5"
        inert
        ref={measured.ruler}
      >
        {entries.map((tab) => (
          <span className={VIEW_TAB} data-tab-key={tab.key} key={tab.key}>
            {tab.label}
            <ViewTabCount count={counts?.get(tab.key) ?? null} />
          </span>
        ))}
        <span className={VIEW_TAB} data-tab-more="">
          <ViewTabsMoreFace />
        </span>
      </div>
    </div>
  );
}
