import type { ViewableLevel } from "@avazal/schema/refs/viewable-share";
import { sharedPagePath } from "@avazal/schema/refs/viewable-share";
import { Button } from "@avazal/ui/components/buttons/button";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { Input } from "@avazal/ui/components/inputs/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { useCopy } from "@avazal/ui/hooks/use-copy";
import {
  ArrowCounterClockwiseIcon,
  CheckIcon,
  CopyIcon,
  ExportIcon,
  GlobeIcon,
  type Icon,
  LockSimpleIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import { webLink } from "@/lib/desktop/web-link";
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

const PROTOCOL = /^https?:\/\//;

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

const webLinkQuery = (path: string) =>
  queryOptions({
    queryKey: ["web-link", path] as const,
    queryFn: () => webLink(path),
    staleTime: Number.POSITIVE_INFINITY,
  });

function useShareLink(path: string) {
  const { data: link = "" } = useQuery(webLinkQuery(path));
  const { copied, copy } = useCopy();
  const Glyph = copied ? CheckIcon : CopyIcon;
  return {
    field: (
      <Input
        aria-label="Link"
        className="truncate bg-alpha-4 font-mono text-ink-muted shadow-none"
        data-share-link=""
        onFocus={(event) => event.currentTarget.select()}
        readOnly
        size="sm"
        value={link.replace(PROTOCOL, "")}
      />
    ),
    copy: (
      <Button
        className="ml-auto px-2"
        data-share-copy=""
        disabled={link === ""}
        onClick={() => copy(link)}
        size="sm"
        variant="ghost"
      >
        <Glyph />
        {copied ? "Copied" : "Copy link"}
      </Button>
    ),
  };
}

export function ViewableShare({
  viewable,
  workspaceName,
}: {
  readonly viewable: Viewable;
  readonly workspaceName: string | null;
}) {
  const { access, resetLink, saving, setLevel } = useViewableShare(viewable.id);
  const popup = useRef<HTMLDivElement>(null);
  const level = access?.level ?? "org";
  const share = access?.share ?? null;
  const link = useShareLink(
    share === null ? viewable.href : sharedPagePath(share.token)
  );
  return (
    <Popover>
      <PopoverTrigger
        data-viewable-access={level}
        disabled={access === null}
        render={<IconButton aria-label="Share" look="header" title="Share" />}
      >
        <ExportIcon aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="flex w-80 flex-col gap-2.5 p-2"
        data-share-popover=""
        initialFocus={popup}
        ref={popup}
      >
        {link.field}
        <Tabs
          aria-label="Who can open it"
          className="w-full"
          size="md"
          variant="segmented"
        >
          {(access?.levels ?? CHAT_LEVELS).map((option) => {
            const { icon: OptionIcon, label } = LEVELS[option];
            return (
              <Tabs.Tab
                active={option === level}
                className="flex-1 justify-center whitespace-nowrap"
                data-share-level={option}
                disabled={saving || access === null}
                key={option}
                onClick={() => option !== level && setLevel(option)}
              >
                <OptionIcon className="size-3.5" weight="bold" />
                {label}
              </Tabs.Tab>
            );
          })}
        </Tabs>
        <p className="px-1 text-ink-muted text-xs leading-4">
          {describe(level, workspaceName)}
        </p>
        <div className="flex items-center">
          {share === null ? null : (
            <Button
              className="px-2 text-ink-muted"
              data-share-reset=""
              disabled={saving}
              onClick={resetLink}
              size="sm"
              variant="ghost"
            >
              <ArrowCounterClockwiseIcon />
              Reset link
            </Button>
          )}
          {link.copy}
        </div>
      </PopoverContent>
    </Popover>
  );
}
