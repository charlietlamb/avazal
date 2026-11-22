import { CheckIcon } from "@avazal/ui/components/icons/menu-icons";
import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_MARK } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { CloseIcon } from "@/components/icons/app-icons";
import { TabIndicatorMark } from "@/components/tabs/tab-indicator-mark";
import { INDICATOR_TONE } from "@/components/tabs/tab-styles";
import type { TabView } from "@/components/tabs/tab-views";

export function TabMenuRow({
  active,
  onClose,
  onOpen,
  view,
}: {
  readonly active: boolean;
  readonly onClose: (() => void) | null;
  readonly onOpen: () => void;
  readonly view: Pick<TabView, "indicator" | "mark" | "title">;
}) {
  const countTone = view.indicator?.kind === "count" && INDICATOR_TONE.count;
  return (
    <DropdownMenuItem className="group/item" onClick={onOpen}>
      <span className={cn(MENU_MARK, "text-icon", active && "text-ink")}>
        {view.mark}
      </span>
      <span className={cn("flex-1 truncate", countTone)} dir="auto">
        {view.title}
      </span>
      <span className="relative flex h-4.5 min-w-4.5 shrink-0 items-center justify-center">
        <span
          className={cn(
            "flex items-center justify-center",
            onClose !== null && "group-data-highlighted/item:invisible"
          )}
        >
          {active ? (
            <CheckIcon className="size-3 text-icon" />
          ) : (
            <TabIndicatorMark indicator={view.indicator} />
          )}
        </span>
        {onClose === null ? null : (
          <button
            aria-label={`Close ${view.title}`}
            className="absolute inset-0 hidden items-center justify-center rounded-tile text-ink-muted hover:bg-alpha-8 hover:text-ink group-data-highlighted/item:flex"
            onClick={(event) => {
              event.stopPropagation();
              onClose();
            }}
            type="button"
          >
            <CloseIcon />
          </button>
        )}
      </span>
    </DropdownMenuItem>
  );
}
