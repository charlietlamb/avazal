import { cn } from "@avazal/ui/lib/utils";
import { ACTIVE_TAB, TAB_MARK } from "@/components/tabs/tab-styles";
import { useTabView } from "@/components/tabs/tab-view";
import { focusOrder, type PaneLayout } from "@/panes/pane-layout";
import { restoreLayout, showPane, usePaneTabs } from "@/panes/pane-store";

const PILL =
  "flex h-7 max-w-48 shrink-0 items-center gap-1.5 rounded-md bg-tab px-2.5 font-medium text-ink-secondary text-label leading-5 outline-none transition-surface hover:bg-tab-hover focus-visible:ring-1 focus-visible:ring-ink-muted";

/* Paper MP7 and MP4: one pane is shown; the others stay one click away. */
export function PaneSwitcher({
  layout,
  shown,
  zoomed,
}: {
  readonly layout: PaneLayout;
  readonly shown: string;
  readonly zoomed: boolean;
}) {
  const tabs = usePaneTabs();
  const viewOf = useTabView();
  const order = focusOrder(layout);
  return (
    <nav
      aria-label="Panes"
      className="flex h-7 shrink-0 items-center gap-1.5"
      data-pane-switcher=""
    >
      {order.map((id, index) => {
        const tab = tabs.get(id);
        const view = tab === undefined ? null : viewOf(tab);
        return (
          <button
            aria-current={id === shown ? "true" : undefined}
            className={cn(PILL, id === shown && ACTIVE_TAB)}
            key={id}
            onClick={() => showPane(id)}
            type="button"
          >
            <span className={TAB_MARK}>{view?.mark}</span>
            <span className="truncate">
              {view?.title ?? `Pane ${index + 1}`}
            </span>
          </button>
        );
      })}
      <span className="ml-auto flex shrink-0 items-center gap-2 text-ink-faint text-xs">
        {order.indexOf(shown) + 1} of {order.length} shown
        {zoomed ? (
          <button
            className="rounded-sm px-1.5 py-0.5 font-medium text-ink-secondary hover:bg-alpha-4 hover:text-ink"
            onClick={restoreLayout}
            type="button"
          >
            Restore layout ⌘⇧↵
          </button>
        ) : null}
      </span>
    </nav>
  );
}
