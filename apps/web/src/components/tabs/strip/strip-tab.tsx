import { cn } from "@avazal/ui/lib/utils";
import type { CSSProperties, MouseEvent } from "react";
import { TabSlot } from "@/components/tabs/strip/tab-slot";
import { TabFace } from "@/components/tabs/tab-face";
import {
  ACTIVE_TAB,
  INACTIVE_TAB,
  INDICATOR_TONE,
  TAB,
  TAB_LINK,
} from "@/components/tabs/tab-styles";
import type { TabView } from "@/components/tabs/tab-views";

export function StripTab({
  active,
  digit = null,
  fit = false,
  hidden = false,
  hinting = false,
  onClose,
  style,
  tabId,
  view,
}: {
  readonly active: boolean;
  readonly digit?: number | null;
  readonly fit?: boolean;
  readonly hinting?: boolean;
  readonly hidden?: boolean;
  readonly onClose: (event: MouseEvent<HTMLElement>) => void;
  readonly style?: CSSProperties;
  readonly tabId?: string;
  readonly view: TabView;
}) {
  const body = <TabFace active={active} mark={view.mark} title={view.title} />;
  return (
    <li
      className={cn(
        TAB,
        active ? ACTIVE_TAB : INACTIVE_TAB,
        view.indicator && INDICATOR_TONE[view.indicator.kind],
        fit && "w-auto shrink-0"
      )}
      data-design={view.design}
      data-tab-id={tabId}
      hidden={hidden}
      onAuxClick={(event) => {
        if (event.button === 1) {
          event.preventDefault();
          onClose(event);
        }
      }}
      style={style}
      title={view.title}
    >
      {view.link === null ? (
        <span aria-current={active ? "page" : undefined} className={TAB_LINK}>
          {body}
        </span>
      ) : (
        view.link({
          "aria-current": active ? "page" : undefined,
          "data-tab-link": true,
          className: TAB_LINK,
          children: body,
        })
      )}
      <TabSlot
        active={active}
        close={{ label: `Close ${view.title}`, onClose }}
        digit={digit}
        hinting={hinting}
        indicator={view.indicator}
      />
    </li>
  );
}
