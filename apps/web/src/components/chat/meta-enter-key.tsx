import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";

export function MetaEnterKey() {
  const meta = useMetaKeyLabel();
  return (
    <kbd
      aria-hidden
      className="font-medium font-sans text-2xs text-brand-key-foreground leading-4 group-disabled/button:text-disabled-key"
    >
      {meta === "⌘" ? "⌘↵" : "Ctrl ↵"}
    </kbd>
  );
}
