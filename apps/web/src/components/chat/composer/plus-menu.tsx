import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import { FLOATING_PANEL } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentType, ReactElement, SVGProps } from "react";
import { useOpenLink } from "@/chat/provider-links";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ArrowOutIcon } from "@/components/chat/chat-icons";
import {
  AppsIcon,
  BulletListIcon,
  CanvasIcon,
  CodeIcon,
  UploadIcon,
  WorkflowIcon,
} from "@/components/chat/composer/composer-icons";
import {
  COMPOSER_ROW,
  COMPOSER_ROW_NOTE,
  COMPOSER_RULE,
} from "@/components/chat/composer/composer-styles";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

const LINK_OUT: readonly { readonly icon: Icon; readonly label: string }[] = [
  { icon: CanvasIcon, label: "Canvas" },
  { icon: BulletListIcon, label: "List" },
  { icon: WorkflowIcon, label: "Workflows" },
  { icon: AppsIcon, label: "Apps and shortcuts" },
];

export function PlusMenu({
  onOpenChange,
  onSnippet,
  onUpload,
  open,
  trigger,
}: {
  readonly onOpenChange: (open: boolean) => void;
  readonly onSnippet: () => void;
  readonly onUpload: () => void;
  readonly open: boolean;
  readonly trigger: ReactElement;
}) {
  const mod = useMetaKeyLabel();
  const { capabilities } = useChatDirectory();
  const linkOut = capabilities?.linkOut ?? null;
  const openLink = useOpenLink();
  return (
    <DropdownMenu onOpenChange={onOpenChange} open={open}>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent
        className={cn("w-65", FLOATING_PANEL)}
        side="top"
        sideOffset={8}
      >
        <DropdownMenuItem className={COMPOSER_ROW} onClick={onUpload}>
          <UploadIcon />
          <span className="flex-1">Upload from computer</span>
          <span className={COMPOSER_ROW_NOTE}>
            {mod === "⌘" ? "⌘U" : "Ctrl U"}
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem className={COMPOSER_ROW} onClick={onSnippet}>
          <CodeIcon />
          <span className="flex-1">Text snippet</span>
          <span className={COMPOSER_ROW_NOTE}>
            {mod === "⌘" ? "⇧⌘↵" : "Ctrl ⇧ ↵"}
          </span>
        </DropdownMenuItem>
        {linkOut === null ? null : (
          <>
            <div className={COMPOSER_RULE}>
              <span />
            </div>
            {LINK_OUT.map(({ icon: ItemIcon, label }) => (
              <DropdownMenuItem
                className={COMPOSER_ROW}
                key={label}
                onClick={() => openLink("workspace")}
              >
                <ItemIcon />
                <span className="flex-1">{label}</span>
                <span
                  className={cn(
                    COMPOSER_ROW_NOTE,
                    "flex items-center gap-1 [&_svg]:size-2.5"
                  )}
                >
                  Open in {linkOut.label}
                  <ArrowOutIcon />
                </span>
              </DropdownMenuItem>
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
