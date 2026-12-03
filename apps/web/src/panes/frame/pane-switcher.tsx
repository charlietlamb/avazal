import { ChevronIcon } from "@avazal/ui/components/icons/menu-icons";
import { KbdChord } from "@avazal/ui/components/kbd";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { PaneGlyph } from "@/components/tabs/tab-icons";
import { TAB_MARK } from "@/components/tabs/tab-styles";
import { useTabView } from "@/components/tabs/tab-view";
import { focusOrder } from "@/panes/pane-layout";
import { restoreLayout, showPane, usePaneTabs } from "@/panes/pane-store";
import type { SoloPane } from "@/panes/use-solo-pane";

const CHIP =
  "flex h-6 shrink-0 items-center rounded-item font-medium text-ink-muted text-xs leading-4 outline-none transition-surface hover:bg-alpha-4 hover:text-ink focus-visible:ring-1 focus-visible:ring-ink-muted";

export function PaneSwitcher({ solo }: { readonly solo: SoloPane }) {
  const tabs = usePaneTabs();
  const viewOf = useTabView();
  const order = focusOrder(solo.layout);
  return (
    <span
      className="mr-1.5 flex shrink-0 items-center gap-0.5"
      data-pane-switcher=""
    >
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <button
              aria-label="Panes"
              className={`${CHIP} gap-1.25 bg-alpha-4 pr-1.5 pl-2 data-popup-open:text-ink`}
              type="button"
            />
          }
        >
          <PaneGlyph className="size-3.25 shrink-0" />
          {order.indexOf(solo.shown) + 1} of {order.length}
          <ChevronIcon className="size-2.5 text-ink-faint" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {order.map((id, index) => {
            const tab = tabs.get(id);
            const view = tab === undefined ? null : viewOf(tab);
            return (
              <DropdownMenuCheckboxItem
                checked={id === solo.shown}
                key={id}
                onCheckedChange={() => showPane(id)}
              >
                <span className={TAB_MARK}>{view?.mark}</span>
                <span className="truncate">
                  {view?.title ?? `Pane ${index + 1}`}
                </span>
              </DropdownMenuCheckboxItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      {solo.zoomed ? (
        <button
          aria-label="Restore layout"
          className={`${CHIP} gap-1.5 px-2`}
          onClick={restoreLayout}
          type="button"
        >
          Restore
          <KbdChord
            className="h-auto min-w-0 bg-transparent px-0 font-normal text-ink-subtle text-xs shadow-none"
            keys="shift+mod+enter"
          />
        </button>
      ) : null}
    </span>
  );
}
