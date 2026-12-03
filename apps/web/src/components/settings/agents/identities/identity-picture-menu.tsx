import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import {
  PencilSimpleIcon,
  ShuffleIcon,
  TrashIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";

export function IdentityPictureMenu({
  busy,
  children,
  onRegenerate,
  onRemove,
  onUpload,
}: {
  readonly busy: boolean;
  readonly children: ReactNode;
  readonly onRegenerate: () => void;
  readonly onRemove: (() => void) | undefined;
  readonly onUpload: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            aria-label="Change picture"
            className={cn(
              `group relative size-14 shrink-0 rounded-xl outline-none ${FOCUS_RING}`,
              busy && "opacity-50"
            )}
            disabled={busy}
            type="button"
          >
            {children}
            <span className="absolute -right-1 -bottom-1 flex size-5.5 items-center justify-center rounded-full bg-menu text-ink-muted ring-1 ring-line-strong transition-colors group-hover:text-ink">
              <PencilSimpleIcon className="size-3" weight="bold" />
            </span>
          </button>
        }
      />
      <DropdownMenuContent className="min-w-44">
        <DropdownMenuItem onClick={onRegenerate}>
          <ShuffleIcon />
          Regenerate
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onUpload}>
          <UploadSimpleIcon />
          Upload image…
        </DropdownMenuItem>
        {onRemove === undefined ? null : (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onRemove}>
              <TrashIcon />
              Remove upload
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
