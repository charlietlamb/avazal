import { Kbd } from "@avazal/ui/components/kbd";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { keyGlyphs, keySpeech } from "@avazal/ui/lib/keyboard/key-glyphs";
import type { ComponentProps } from "react";
import type { FooterHint as Hint } from "@/mail/reader/reader-hints";

export function FooterHint({
  hint,
  ...button
}: { readonly hint: Hint } & ComponentProps<"button">) {
  const mod = useMetaKeyLabel();
  const tiles = hint.keys.map((keys) => keyGlyphs(keys, mod).join(""));
  return (
    <button
      aria-keyshortcuts={hint.keys
        .map((keys) => keySpeech(keys, mod))
        .join(" ")}
      className="group/hint flex shrink-0 items-center gap-1.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-default"
      data-design="footer-hint"
      disabled={hint.command === null}
      type="button"
      {...button}
    >
      {tiles.map((tile, index) => (
        <Kbd aria-hidden key={`${index}:${tile}`}>
          {tile}
        </Kbd>
      ))}
      <span className="text-ink-faint text-xs leading-4 group-enabled/hint:group-hover/hint:text-ink-secondary">
        {hint.label}
      </span>
    </button>
  );
}
