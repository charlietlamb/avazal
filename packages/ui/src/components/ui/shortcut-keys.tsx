import { Kbd } from "@avazal/ui/components/ui/kbd";
import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";

const SHORTCUT_GLYPHS: Record<string, string> = {
  enter: "↵",
  backspace: "⌫",
  escape: "Esc",
};

export function ShortcutKeys({
  meta = false,
  shortcut,
}: {
  readonly meta?: boolean;
  readonly shortcut: string;
}) {
  const metaKeyLabel = useMetaKeyLabel();

  return (
    <span aria-hidden className="flex items-center gap-0.5 pointer-coarse:hidden">
      {meta ? <Kbd variant="inline">{metaKeyLabel}</Kbd> : null}
      <Kbd variant="inline">{SHORTCUT_GLYPHS[shortcut] ?? shortcut.toUpperCase()}</Kbd>
    </span>
  );
}
