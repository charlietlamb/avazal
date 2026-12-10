import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { flushSync } from "react-dom";
import { SidebarGlyph } from "@/components/tabs/tab-icons";
import { animateLayout } from "@/panes/pane-motion";

export function SidebarToggle({
  reveal = false,
}: {
  readonly reveal?: boolean;
}) {
  const { isMobile, open, openMobile, preview, toggleSidebar } = useSidebar();
  const { inPane } = usePaneScope();
  const canReveal = reveal && !(isMobile || inPane || open);
  return (
    <IconButton
      aria-controls={canReveal ? preview.id : undefined}
      aria-expanded={canReveal ? preview.active !== null : undefined}
      aria-keyshortcuts={canReveal ? "ArrowDown" : undefined}
      aria-label="Toggle sidebar"
      aria-pressed={isMobile ? openMobile : open}
      look="titlebar"
      onClick={(event) => {
        if (event.detail !== 0 || isMobile) {
          animateLayout(toggleSidebar);
          return;
        }
        flushSync(toggleSidebar);
        if (open) {
          preview.trigger.current?.focus();
        } else if (canReveal) {
          preview.panel.current?.focus();
        }
      }}
      onKeyDown={
        canReveal
          ? (event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                preview.showFromKeyboard();
              }
            }
          : undefined
      }
      onPointerEnter={
        canReveal
          ? (event) => {
              if (
                event.pointerType === "mouse" &&
                matchMedia("(any-hover: hover) and (any-pointer: fine)").matches
              ) {
                preview.showOnHover();
              }
            }
          : undefined
      }
      onPointerLeave={canReveal ? preview.scheduleClose : undefined}
      ref={canReveal ? preview.trigger : undefined}
    >
      <SidebarGlyph className="size-3.75" />
    </IconButton>
  );
}
