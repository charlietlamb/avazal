import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import type { ComponentProps } from "react";
import { keyGlyphs, keySpeech } from "@/mail/keymap";
import type { FooterHint as Hint } from "@/mail/reader-hints";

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
        <kbd
          aria-hidden
          className="flex h-4 min-w-4 items-center justify-center rounded-[4px] bg-chip px-1 font-sans text-[10px] text-ink-muted leading-3"
          key={`${index}:${tile}`}
        >
          {tile}
        </kbd>
      ))}
      <span className="text-ink-faint text-xs leading-4 group-enabled/hint:group-hover/hint:text-ink-secondary">
        {hint.label}
      </span>
    </button>
  );
}
