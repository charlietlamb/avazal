import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import {
  ArrowUpIcon,
  CaretDownIcon,
  CaretRightIcon,
} from "@phosphor-icons/react";
import { useState } from "react";
import { openCommandMenuWith } from "@/command-menu/command-menu-state";
import type { CommandMenuApp } from "@/command-menu/command-menu-types";
import { recentPlaceKey } from "@/command-menu/recent-place-key";
import { useRecentPlaces } from "@/command-menu/recent-places";
import { RecentPlaceCard } from "@/components/new-tab/recent-place-card";
import { useActiveWorkspaceName } from "@/components/shell/use-active-workspace-name";
import { useTabView } from "@/components/tabs/tab-view";
import { useOpenTab } from "@/tabs/use-open-tab";

const SHOWN = 6;

const SCOPES: readonly {
  readonly app: CommandMenuApp;
  readonly label: string;
}[] = [
  { app: "all", label: "Everywhere" },
  { app: "chat", label: "Chat" },
  { app: "mail", label: "Mail" },
  { app: "files", label: "Files" },
  { app: "calendar", label: "Calendar" },
];

function Composer() {
  const [scope, setScope] = useState(SCOPES[0]);
  const search = (query: string) => openCommandMenuWith(query, scope.app);
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-alpha-4 pt-3 pr-3 pb-2.5 pl-3.5 shadow-[inset_0_0_0_1px_var(--color-alpha-8)]">
      <input
        aria-label="Go to a channel, person, email or file"
        autoFocus
        className="min-h-10 bg-transparent text-ink text-sm leading-5 outline-none placeholder:text-ink-subtle"
        onChange={(event) => search(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            search("");
          }
        }}
        placeholder="Go to a channel, person, email or file"
        value=""
      />
      <div className="flex items-center gap-3">
        <DropdownMenu>
          <DropdownMenuTrigger
            className={cn(
              "flex items-center gap-1 rounded-sm text-ink-faint text-xs leading-4 outline-none hover:text-ink-muted",
              FOCUS_RING
            )}
          >
            {scope.label}
            <CaretDownIcon className="size-2.5" weight="bold" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-40">
            {SCOPES.map((option) => (
              <DropdownMenuItem
                key={option.app}
                onClick={() => setScope(option)}
              >
                {option.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <span className="flex-1" />
        <button
          aria-label="Search"
          className={cn(
            "flex size-6 items-center justify-center rounded-full bg-ink-ghost text-ink-secondary outline-none hover:text-ink",
            FOCUS_RING
          )}
          onClick={() => search("")}
          type="button"
        >
          <ArrowUpIcon className="size-3" weight="bold" />
        </button>
      </div>
    </div>
  );
}

export function NewTabPage() {
  const places = useRecentPlaces().slice(0, SHOWN);
  const viewOf = useTabView();
  const open = useOpenTab();
  const workspace = useActiveWorkspaceName();
  const now = new Date();
  return (
    <section
      aria-label="New tab"
      className="flex min-h-0 flex-1 justify-center overflow-y-auto px-6 pt-28 pb-12"
      data-design="new-tab"
    >
      <div className="flex w-full max-w-180 flex-col gap-2.5">
        <div className="flex items-center gap-1.5 px-1 text-xs leading-4">
          {workspace === null ? null : (
            <>
              <span className="flex size-3.5 items-center justify-center rounded-sm bg-alpha-8 font-semibold text-[9px] text-ink-secondary">
                {workspace.slice(0, 1).toUpperCase()}
              </span>
              <span className="text-ink-muted">{workspace}</span>
              <CaretRightIcon
                className="size-2.5 text-ink-subtle"
                weight="bold"
              />
            </>
          )}
          <span className="text-ink-faint">New tab</span>
        </div>
        <Composer />
        {places.length === 0 ? null : (
          <div className="flex flex-col gap-2.5 pt-6.5">
            <h2 className="px-1 font-medium text-ink-muted text-xs leading-4">
              Jump back in
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {places.map((place) => (
                <RecentPlaceCard
                  key={recentPlaceKey(place)}
                  now={now}
                  onOpen={() => open(place)}
                  place={place}
                  view={viewOf(place)}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
