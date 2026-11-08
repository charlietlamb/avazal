import { KbdChord } from "@avazal/ui/components/kbd";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_HINT } from "@avazal/ui/lib/popup";
import type { ComponentType, ReactElement, SVGProps } from "react";
import { useOpenLink } from "@/chat/connect/provider-links";
import {
  AppsIcon,
  BulletListIcon,
  CanvasIcon,
  CodeIcon,
  UploadIcon,
  WorkflowIcon,
} from "@/components/chat/composer/frame/composer-icons";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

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
  const { capabilities } = useChatDirectory();
  const linkOut = capabilities?.linkOut ?? null;
  const openLink = useOpenLink();
  return (
    <DropdownMenu onOpenChange={onOpenChange} open={open}>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent
        align="start"
        className="w-70"
        side="top"
        sideOffset={8}
      >
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={onUpload}>
            <UploadIcon />
            <span className="flex-1">Upload from computer</span>
            <KbdChord className="ml-auto" keys="mod+u" />
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onSnippet}>
            <CodeIcon />
            <span className="flex-1">Text snippet</span>
            <KbdChord className="ml-auto" keys="shift+mod+enter" />
          </DropdownMenuItem>
        </DropdownMenuGroup>
        {linkOut === null ? null : (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {LINK_OUT.map(({ icon: ItemIcon, label }) => (
                <DropdownMenuItem
                  key={label}
                  onClick={() => openLink("workspace")}
                >
                  <ItemIcon />
                  <span className="flex-1">{label}</span>
                  <span className={MENU_HINT}>Open in {linkOut.label} ↗</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
