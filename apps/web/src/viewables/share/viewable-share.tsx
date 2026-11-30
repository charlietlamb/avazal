import { sharedPagePath } from "@avazal/schema/refs/viewable-share";
import { RadioGroup } from "@avazal/ui/components/inputs/radio-group";
import { RadioOption } from "@avazal/ui/components/inputs/radio-option";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { GlobeIcon, LockSimpleIcon } from "@phosphor-icons/react";
import { ShareCopyLink } from "@/viewables/share/share-copy-link";
import { useViewableShare } from "@/viewables/share/use-viewable-share";
import type { Viewable } from "@/viewables/viewables";

const PUBLIC = "public";
const WORKSPACE = "workspace";

const absolute = (path: string) => new URL(path, window.location.origin).href;

/* Workspace-only by default; anyone who can view it can publish a read-only link and turn it off again. */
export function ViewableShare({
  onOpenChange,
  open,
  viewable,
  workspaceName,
}: {
  readonly onOpenChange: (open: boolean) => void;
  readonly open: boolean;
  readonly viewable: Viewable;
  readonly workspaceName: string | null;
}) {
  const { saving, setPublic, share } = useViewableShare(viewable.id);
  const access = share === null ? WORKSPACE : PUBLIC;
  const Icon = share === null ? LockSimpleIcon : GlobeIcon;
  return (
    <Popover onOpenChange={onOpenChange} open={open}>
      <PopoverTrigger
        className={cn(
          buttonVariants({ variant: "hairline", size: "compact-md" }),
          "gap-1.5 px-2.5 text-ink-secondary"
        )}
        data-viewable-access={access}
      >
        <Icon className="size-3.5" weight="bold" />
        {share === null ? "Workspace" : "Public"}
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" data-share-popover="">
        <RadioGroup
          aria-label="Who can open the link"
          className="gap-0 py-1"
          disabled={saving}
          onValueChange={(value) => setPublic(value === PUBLIC)}
          value={access}
        >
          <RadioOption
            description={`Only members of ${workspaceName ?? "this workspace"}`}
            selected={access === WORKSPACE}
            title="Workspace"
            value={WORKSPACE}
          />
          <RadioOption
            description="View only, no sign-in needed"
            selected={access === PUBLIC}
            title="Anyone with the link"
            value={PUBLIC}
          />
        </RadioGroup>
        <div className="border-border-subtle border-t p-2">
          <ShareCopyLink
            link={absolute(
              share === null ? viewable.href : sharedPagePath(share.token)
            )}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
