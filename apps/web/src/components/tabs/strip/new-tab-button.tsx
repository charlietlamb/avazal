import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { keyGlyphs } from "@avazal/ui/lib/keyboard/key-glyphs";
import { PlusIcon } from "@/components/icons/app-icons";

export function NewTabButton({ onClick }: { readonly onClick: () => void }) {
  const mod = useMetaKeyLabel();
  return (
    <IconButton
      aria-label="New tab"
      data-tab-new=""
      look="titlebar"
      onClick={onClick}
      title={`New tab (${keyGlyphs("mod+t", mod).join("")})`}
    >
      <PlusIcon />
    </IconButton>
  );
}
