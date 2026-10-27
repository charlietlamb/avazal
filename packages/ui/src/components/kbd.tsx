import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import { chordGlyphs, keyGlyphs, keySpeech } from "@avazal/ui/lib/key-glyphs";
import { cn } from "@avazal/ui/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

const TILE = "inline-flex shrink-0 items-center justify-center tabular-nums";

const kbdVariants = cva("font-sans", {
  variants: {
    variant: {
      default: `${TILE} h-4.5 min-w-4.5 rounded-tile bg-key px-1.25 font-medium text-2xs text-ink-muted leading-3 shadow-key`,
      inline: `${TILE} h-4 min-w-4 rounded border border-current/15 bg-current/10 px-1 font-medium text-3xs text-current/70 leading-none`,
      brand: `${TILE} size-4 rounded bg-brand-key text-2xs text-brand-key-foreground leading-3`,
      "brand-tile": `${TILE} h-4 rounded-tile bg-brand-key px-0.75 font-medium text-2xs text-brand-key-foreground leading-3 group-disabled/button:bg-transparent group-disabled/button:text-disabled-key`,
      "brand-label":
        "font-medium text-2xs text-brand-key-foreground leading-4 group-disabled/button:text-disabled-key",
    },
  },
  defaultVariants: { variant: "default" },
});

type KbdProps = ComponentProps<"kbd"> & VariantProps<typeof kbdVariants>;

function KbdRoot({ className, variant, ...props }: KbdProps) {
  return <kbd className={cn(kbdVariants({ variant }), className)} {...props} />;
}

export function KbdChord({
  keys,
  ...props
}: Omit<KbdProps, "children"> & { readonly keys: string }) {
  const mod = useMetaKeyLabel();
  return <KbdRoot {...props}>{keyGlyphs(keys, mod).join("")}</KbdRoot>;
}

export function KbdKeys({ keys }: { readonly keys: readonly string[] }) {
  const mod = useMetaKeyLabel();
  return (
    <span>
      <span className="sr-only">
        {keys.map((sequence) => keySpeech(sequence, mod)).join(", ")}
      </span>
      <span aria-hidden className="flex gap-1">
        {keys.map((sequence) => (
          <KbdRoot key={sequence}>{keyGlyphs(sequence, mod).join("")}</KbdRoot>
        ))}
      </span>
    </span>
  );
}

export function KbdShortcut({ keys }: { readonly keys: string }) {
  const mod = useMetaKeyLabel();
  return (
    <span
      aria-hidden
      className="flex pointer-coarse:hidden items-center gap-0.5"
    >
      {chordGlyphs(keys, mod).map((glyph) => (
        <KbdRoot key={glyph} variant="inline">
          {glyph}
        </KbdRoot>
      ))}
    </span>
  );
}

export const Kbd = Object.assign(KbdRoot, {
  Chord: KbdChord,
  Keys: KbdKeys,
  Shortcut: KbdShortcut,
});
