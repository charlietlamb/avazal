import type { ViewableLevel } from "@avazal/schema/refs/viewable-share";
import { sharedPagePath } from "@avazal/schema/refs/viewable-share";
import { Button } from "@avazal/ui/components/buttons/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { monthDay } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import {
  ArrowCounterClockwiseIcon,
  CaretDownIcon,
  GlobeIcon,
  type Icon,
  LockSimpleIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react";
import { useCopyLink } from "@/viewables/share/use-copy-link";
import { useViewableShare } from "@/viewables/share/use-viewable-share";
import type { Viewable } from "@/viewables/viewables";

const LEVELS: Readonly<
  Record<ViewableLevel, { readonly icon: Icon; readonly label: string }>
> = {
  private: { icon: LockSimpleIcon, label: "Just me" },
  org: { icon: UsersThreeIcon, label: "Org" },
  public: { icon: GlobeIcon, label: "Public" },
};

const CHAT_LEVELS: readonly ViewableLevel[] = ["org", "public"];

const describe = (level: ViewableLevel, workspaceName: string | null) => {
  switch (level) {
    case "private":
      return "Only you can open it.";
    case "org":
      return `Anyone in ${workspaceName ?? "your workspace"} can open it.`;
    default:
      return "Anyone with the link can view. No sign-in, read-only.";
  }
};

/* Paper S1 · A: who can open it, as one segmented choice, with the public link under it. */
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
  const { access, resetLink, saving, setLevel } = useViewableShare(viewable.id);
  const { CopyIcon, copied, copyLink } = useCopyLink();
  const level = access?.level ?? "org";
  const share = access?.share ?? null;
  const { icon: LevelIcon, label } = LEVELS[level];
  return (
    <Popover onOpenChange={onOpenChange} open={open}>
      <PopoverTrigger
        className={cn(
          buttonVariants({ variant: "hairline", size: "compact-md" }),
          "gap-1.5 pr-1.5 pl-2.5 text-ink-secondary"
        )}
        data-viewable-access={level}
        disabled={access === null}
      >
        <LevelIcon className="size-3.5" weight="bold" />
        {label}
        <CaretDownIcon className="size-3 text-ink-faint" weight="bold" />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="flex w-80 flex-col gap-3 p-3"
        data-share-popover=""
      >
        <Tabs
          aria-label="Who can open it"
          className="w-full"
          size="md"
          variant="segmented"
        >
          {(access?.levels ?? CHAT_LEVELS).map((option) => {
            const { icon: OptionIcon, label: optionLabel } = LEVELS[option];
            return (
              <Tabs.Tab
                active={option === level}
                className="flex-1 justify-center"
                data-share-level={option}
                disabled={saving || access === null}
                key={option}
                onClick={() => option !== level && setLevel(option)}
              >
                <OptionIcon className="size-3.5" weight="bold" />
                {optionLabel}
              </Tabs.Tab>
            );
          })}
        </Tabs>
        <p className="px-0.5 text-ink-muted text-label leading-4.5">
          {describe(level, workspaceName)}
        </p>
        {share === null ? (
          <Button
            data-share-copy=""
            onClick={() => copyLink(viewable.href)}
            size="sm"
            variant="line"
          >
            <CopyIcon weight="bold" />
            {copied ? "Copied" : "Copy link"}
          </Button>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <span
                className="flex h-7 min-w-0 flex-1 items-center truncate rounded-control bg-alpha-4 px-2.5 text-ink-secondary text-label"
                data-share-link=""
              >
                {sharedPagePath(share.token).slice(1)}
              </span>
              <Button
                data-share-copy=""
                onClick={() => copyLink(sharedPagePath(share.token))}
                size="sm"
                variant="line"
              >
                <CopyIcon weight="bold" />
                {copied ? "Copied" : "Copy link"}
              </Button>
            </div>
            <div className="-mx-3 -mb-3 flex items-center justify-between border-border-subtle border-t px-3 py-2">
              <button
                className="flex items-center gap-1.5 text-ink-muted text-label hover:text-ink disabled:opacity-50"
                data-share-reset=""
                disabled={saving}
                onClick={resetLink}
                type="button"
              >
                <ArrowCounterClockwiseIcon className="size-3.5" weight="bold" />
                Reset link
              </button>
              <span className="text-ink-faint text-label">
                Public since {monthDay(share.enabledAt)}
              </span>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
