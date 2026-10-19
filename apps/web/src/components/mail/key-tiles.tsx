import { Kbd } from "@avazal/ui/components/ui/kbd";
import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import { keyGlyphs, keySpeech } from "@/mail/keymap";

export function KeyTiles({
  keys,
  variant = "tile",
}: {
  readonly keys: readonly string[];
  readonly variant?: "tile" | "muted" | "brand";
}) {
  const mod = useMetaKeyLabel();
  return (
    <span>
      <span className="sr-only">
        {keys.map((sequence) => keySpeech(sequence, mod)).join(", ")}
      </span>
      <span aria-hidden className="flex gap-1">
        {keys
          .flatMap((sequence) => keyGlyphs(sequence, mod))
          .map((glyph, index) => (
            <Kbd key={`${index}:${glyph}`} variant={variant}>
              {glyph}
            </Kbd>
          ))}
      </span>
    </span>
  );
}
