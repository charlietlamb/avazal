import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useCopy } from "@avazal/ui/hooks/use-copy";
import {
  CheckIcon,
  CopyIcon,
  type Icon,
  LinkIcon,
  MarkdownLogoIcon,
} from "@phosphor-icons/react";
import { webLink } from "@/lib/desktop/web-link";

export interface CopyItem {
  readonly icon: Icon;
  readonly label: string;
  readonly value: () => Promise<string> | string;
}

export const copyLinkItem = (path: string): CopyItem => ({
  icon: LinkIcon,
  label: "Copy link",
  value: () => webLink(path),
});

export const copyMarkdownItem = (markdown: string): CopyItem => ({
  icon: MarkdownLogoIcon,
  label: "Copy Markdown",
  value: () => markdown,
});

export function CopyMenu({ items }: { readonly items: readonly CopyItem[] }) {
  const { copied, copy } = useCopy();
  const Glyph = copied ? CheckIcon : CopyIcon;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <IconButton
            aria-label={copied ? "Copied" : "Copy"}
            look="header"
            title="Copy"
          />
        }
      >
        <Glyph aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44" data-copy-menu="">
        {items.map(({ icon: ItemIcon, label, value }) => (
          <DropdownMenuItem
            key={label}
            onClick={async () => copy(await value())}
          >
            <ItemIcon aria-hidden="true" />
            {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
