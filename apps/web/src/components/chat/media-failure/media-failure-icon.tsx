import type { Icon } from "@phosphor-icons/react";

export function MediaFailureIcon({ icon: Glyph }: { readonly icon: Icon }) {
  return <Glyph aria-hidden className="size-5 shrink-0 text-icon" />;
}
