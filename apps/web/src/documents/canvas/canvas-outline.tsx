import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { cn } from "@avazal/ui/lib/utils";
import { type RefObject, useEffect, useRef } from "react";
import { useCanvasOutline } from "@/documents/canvas/live/use-canvas-outline";

export function CanvasOutline({
  scrollRef,
  enabled,
}: {
  readonly scrollRef: RefObject<HTMLDivElement | null>;
  readonly enabled: boolean;
}) {
  const { sections, active, scrollable } = useCanvasOutline(scrollRef, enabled);
  const railRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const rail = railRef.current;
    const current = rail?.children.item(active);
    if (!(rail && current instanceof HTMLElement)) {
      return;
    }
    if (
      current.offsetTop < rail.scrollTop ||
      current.offsetTop + current.offsetHeight >
        rail.scrollTop + rail.clientHeight
    ) {
      rail.scrollTop = current.offsetTop - rail.clientHeight / 2;
    }
  }, [active, sections]);
  if (!(enabled && scrollable) || sections.length < 2) {
    return null;
  }
  return (
    <nav aria-label="Canvas sections" className="canvas-outline" ref={railRef}>
      {sections.map((section, index) => (
        <Tooltip key={section.key}>
          <TooltipTrigger
            aria-current={index === active ? "location" : undefined}
            aria-label={`Jump to ${section.label}`}
            className="canvas-outline-item"
            onClick={(event) => {
              const root = scrollRef.current;
              if (!root) {
                return;
              }
              root.scrollTo({
                top:
                  index === 0
                    ? 0
                    : root.scrollTop +
                      section.element.getBoundingClientRect().top -
                      root.getBoundingClientRect().top -
                      32,
                behavior:
                  event.detail === 0 ||
                  window.matchMedia("(prefers-reduced-motion: reduce)").matches
                    ? "instant"
                    : "smooth",
              });
            }}
            onMouseDown={(event) => event.preventDefault()}
            type="button"
          >
            <span
              aria-hidden="true"
              className={cn(
                "canvas-outline-mark",
                index === active && "canvas-outline-mark-active"
              )}
              style={{ width: Math.max(6, 12 - (section.level - 1) * 2) }}
            />
          </TooltipTrigger>
          <TooltipContent role="tooltip" side="right">
            {section.label}
          </TooltipContent>
        </Tooltip>
      ))}
    </nav>
  );
}
