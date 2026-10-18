import { Kbd } from "@avazal/ui/components/ui/kbd";
import { keyGlyphs } from "@/mail/keymap";

export function KeyTiles({
  keys,
  variant = "tile",
}: {
  readonly keys: readonly string[];
  readonly variant?: "tile" | "muted" | "brand";
}) {
  return (
    <span aria-hidden className="flex gap-1">
      {keys.flatMap(keyGlyphs).map((glyph) => (
        <Kbd key={glyph} variant={variant}>
          {glyph}
        </Kbd>
      ))}
    </span>
  );
}
