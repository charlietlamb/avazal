import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/tooltip";
import { cn } from "@avazal/ui/lib/utils";
import type { RefObject } from "react";
import { useCanvasOutline } from "@/documents/use-canvas-outline";

export function CanvasOutline({
  scrollRef,
  enabled,
}: {
  readonly scrollRef: RefObject<HTMLDivElement | null>;
  readonly enabled: boolean;
}) {
  const { sections, active, scrollable } = useCanvasOutline(scrollRef, enabled);
  if (!(enabled && scrollable) || sections.length < 2) {
    return null;
  }
  return (
    <nav aria-label="Canvas sections" className="canvas-outline">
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
            ref={(node) => {
              const rail = node?.closest("nav");
              if (
                node &&
                rail &&
                index === active &&
                (node.offsetTop < rail.scrollTop ||
                  node.offsetTop + node.offsetHeight >
                    rail.scrollTop + rail.clientHeight)
              ) {
                rail.scrollTop = node.offsetTop - rail.clientHeight / 2;
              }
            }}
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
