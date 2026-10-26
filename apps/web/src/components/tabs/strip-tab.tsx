import { cn } from "@avazal/ui/lib/utils";
import type { CSSProperties, MouseEvent, ReactNode } from "react";
import { CloseIcon } from "@/components/mail/nav-icons";
import {
  ACTIVE_TAB,
  TAB,
  TAB_CLOSE,
  TAB_LINK,
  TAB_MARK,
  TAB_TITLE,
} from "@/components/tabs/tab-styles";
import type { TabView } from "@/components/tabs/tab-view";

export function StripTab({
  active,
  fit = false,
  hidden = false,
  onClose,
  style,
  view,
}: {
  readonly active: boolean;
  readonly fit?: boolean;
  readonly hidden?: boolean;
  readonly onClose: (event: MouseEvent<HTMLElement>) => void;
  readonly style?: CSSProperties;
  readonly view: TabView;
}) {
  const body: ReactNode = (
    <>
      <span className={TAB_MARK}>{view.mark}</span>
      <span className={TAB_TITLE} dir="auto">
        {view.title}
      </span>
    </>
  );
  return (
    <li
      className={cn(TAB, active && ACTIVE_TAB, fit && "w-auto shrink-0")}
      data-design={view.design}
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
          className: TAB_LINK,
          children: body,
        })
      )}
      <button
        aria-label={`Close ${view.title}`}
        className={cn(
          TAB_CLOSE,
          active
            ? "flex"
            : "hidden group-focus-within/tab:flex group-hover/tab:flex"
        )}
        data-tab-close=""
        onClick={onClose}
        type="button"
      >
        <CloseIcon />
      </button>
    </li>
  );
}
