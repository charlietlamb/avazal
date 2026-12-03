import type { ViewableLevel } from "@avazal/schema/refs/viewable-share";
import { sharedPagePath } from "@avazal/schema/refs/viewable-share";
import { Button } from "@avazal/ui/components/buttons/button";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { useCopy } from "@avazal/ui/hooks/use-copy";
import { MENU_FIELD, MENU_LABEL, MENU_SEPARATOR } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import {
  ArrowCounterClockwiseIcon,
  ExportIcon,
  LinkIcon,
} from "@phosphor-icons/react";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import { webLink } from "@/lib/desktop/web-link";
import { ShareLevelRow } from "@/viewables/share/share-level-row";
import { useViewableShare } from "@/viewables/share/use-viewable-share";
import type { Viewable } from "@/viewables/viewables";

const CHAT_LEVELS: readonly ViewableLevel[] = ["org", "public"];

const FOOTNOTES: Readonly<Record<ViewableLevel, string>> = {
  private: "Not shared with anyone.",
  org: "Members sign in to open it.",
  public: "Anyone with the link can view.",
};

const PROTOCOL = /^https?:\/\//;

const webLinkQuery = (path: string) =>
  queryOptions({
    queryKey: ["web-link", path] as const,
    queryFn: () => webLink(path),
    staleTime: Number.POSITIVE_INFINITY,
  });

function ShareLink({ path }: { readonly path: string }) {
  const { data: link = "" } = useQuery(webLinkQuery(path));
  const { copied, copy } = useCopy(link);
  return (
    <div className={cn(MENU_FIELD, "mx-0 my-0.5 pr-1")}>
      <LinkIcon aria-hidden="true" className="size-3.5" />
      <input
        aria-label="Link"
        className="min-w-0 flex-1 truncate bg-transparent font-mono text-ink-muted text-xs leading-4 outline-none"
        data-share-link=""
        onFocus={(event) => event.currentTarget.select()}
        readOnly
        value={link.replace(PROTOCOL, "")}
      />
      <Button
        aria-label={copied ? "Copied" : "Copy link"}
        className="h-6.5 w-15 bg-chip px-0 text-ink-menu"
        data-share-copy=""
        disabled={link === ""}
        onClick={() => copy(link)}
        size="compact-sm"
        variant="ghost"
      >
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

/* Paper S1 · A: menu rows for who can open it, the link field, one fixed footnote line. */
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
        className="flex w-75 flex-col p-1"
        data-share-popover=""
        initialFocus={popup}
        ref={popup}
      >
        <fieldset className="flex flex-col">
          <legend className={MENU_LABEL}>Who can open it</legend>
          {(access?.levels ?? CHAT_LEVELS).map((option) => (
            <ShareLevelRow
              active={option === level}
              disabled={saving || access === null}
              key={option}
              level={option}
              onSelect={() => option !== level && setLevel(option)}
              workspaceName={workspaceName}
            />
          ))}
        </fieldset>
        <div className={cn(MENU_SEPARATOR, "mx-0")} />
        <ShareLink
          path={share === null ? viewable.href : sharedPagePath(share.token)}
        />
        <div className="flex h-7 shrink-0 items-center gap-2 pr-1 pl-2">
          <p className="min-w-0 flex-1 truncate text-ink-subtle text-xs leading-4">
            {FOOTNOTES[level]}
          </p>
          {share === null ? null : (
            <Button
              className="h-6 gap-1.25 px-1.5 font-normal text-ink-faint [&_svg]:size-3"
              data-share-reset=""
              disabled={saving}
              onClick={resetLink}
              size="compact-sm"
              variant="ghost"
            >
              <ArrowCounterClockwiseIcon aria-hidden="true" />
              Reset link
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
