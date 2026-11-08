import type { ComponentType } from "react";

export function CommandMenuIcon({
  icon: Glyph,
}: {
  readonly icon: ComponentType<{ readonly className?: string }>;
}) {
  return (
    <Glyph className="size-3.75 shrink-0 text-icon group-data-[selected=true]/command-item:text-ink-secondary" />
  );
}
