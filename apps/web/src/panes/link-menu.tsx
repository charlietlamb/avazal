import {
  DropdownMenu,
  DropdownMenuContent,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useEffect, useState } from "react";
import { OpenElsewhereItems } from "@/panes/open-elsewhere";

interface Spot {
  readonly href: string;
  readonly link: HTMLAnchorElement;
  readonly x: number;
  readonly y: number;
}

/* Links that already have their own menu (messages, tabs, sidebar rows) claim the
   event first; text fields keep the browser's menu. */
const SKIP = "[contenteditable], input, textarea, [data-tab-strip]";

const spotAt = (event: MouseEvent): Spot | null => {
  if (event.defaultPrevented || !(event.target instanceof Element)) {
    return null;
  }
  const link = event.target.closest<HTMLAnchorElement>("a[href]");
  if (
    link === null ||
    link.closest(SKIP) !== null ||
    link.origin !== window.location.origin ||
    link.hasAttribute("download") ||
    (link.target !== "" && link.target !== "_self")
  ) {
    return null;
  }
  return {
    href: `${link.pathname}${link.search}${link.hash}`,
    link,
    x: event.clientX,
    y: event.clientY,
  };
};

/* Right-click any place in the app to open it in a new tab or a new pane. */
export function LinkMenu() {
  const [spot, setSpot] = useState<Spot | null>(null);
  useEffect(() => {
    const open = (event: MouseEvent) => {
      const next = spotAt(event);
      if (next !== null) {
        event.preventDefault();
        setSpot(next);
      }
    };
    window.addEventListener("contextmenu", open);
    return () => window.removeEventListener("contextmenu", open);
  }, []);
  const anchor =
    spot === null
      ? undefined
      : {
          getBoundingClientRect: () => new DOMRect(spot.x, spot.y, 0, 0),
        };
  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (!open) {
          setSpot(null);
        }
      }}
      open={spot !== null}
    >
      <DropdownMenuContent
        anchor={anchor}
        className="w-60"
        data-design="link-menu"
      >
        {spot === null ? null : (
          <OpenElsewhereItems href={spot.href} origin={spot.link} />
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
