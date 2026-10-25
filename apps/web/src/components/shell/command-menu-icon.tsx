import type { ComponentType } from "react";

export function CommandMenuIcon({
  icon: Glyph,
}: {
  readonly icon: ComponentType<{ readonly className?: string }>;
}) {
  return <Glyph className="size-3.5 shrink-0 text-ink-muted" />;
}
