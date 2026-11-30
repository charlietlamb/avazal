import { cn } from "@avazal/ui/lib/utils";
import type { CSSProperties, ReactNode } from "react";

const BAND_PX = 48;

const trackHighlightBelow = (footer: HTMLDivElement | null) => {
  const content = footer?.parentElement;
  const scroller = content?.parentElement;
  if (!(footer && content && scroller)) {
    return;
  }
  const update = () => {
    const row = content.querySelector("[data-highlighted]");
    const bandTop = footer.getBoundingClientRect().bottom - BAND_PX;
    footer.toggleAttribute(
      "data-lit",
      row !== null && row.getBoundingClientRect().bottom > bandTop
    );
  };
  const observer = new MutationObserver(update);
  observer.observe(content, {
    attributeFilter: ["data-highlighted"],
    attributes: true,
    subtree: true,
  });
  scroller.addEventListener("scroll", update, { passive: true });
  return () => {
    observer.disconnect();
    scroller.removeEventListener("scroll", update);
  };
};

export function StreamFooter({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <>
      <div aria-hidden className="h-5 shrink-0" />
      <div
        className={cn(
          "sticky bottom-0 z-10 pb-3",
          "bg-[linear-gradient(to_top,var(--color-panel)_var(--band),transparent_var(--band))]",
          "data-lit:bg-[linear-gradient(to_top,var(--color-fill-card)_var(--band),transparent_var(--band)),linear-gradient(to_top,var(--color-panel)_var(--band),transparent_var(--band))]",
          className
        )}
        data-stream-footer=""
        ref={trackHighlightBelow}
        style={{ "--band": `${BAND_PX}px` } as CSSProperties}
      >
        {children}
      </div>
    </>
  );
}
