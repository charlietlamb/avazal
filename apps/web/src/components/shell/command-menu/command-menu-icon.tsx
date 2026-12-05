import { PALETTE_ICON } from "@avazal/ui/lib/popup";
import type { ComponentType } from "react";

export function CommandMenuIcon({
  icon: Glyph,
}: {
  readonly icon: ComponentType<{ readonly className?: string }>;
}) {
  return (
    <Glyph className={PALETTE_ICON} />
  );
}
