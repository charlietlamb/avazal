import { CaretRightIcon } from "@phosphor-icons/react";
import { recentPlaceKey } from "@/command-menu/recent/recent-place-key";
import { useRecentPlaces } from "@/command-menu/recent/recent-places";
import { NewTabSearch } from "@/components/new-tab/new-tab-search";
import { RecentPlaceCard } from "@/components/new-tab/recent-place-card";
import { useActiveWorkspaceName } from "@/components/shell/account/use-active-workspace-name";
import { useTabView } from "@/components/tabs/tab-view";
import { useOpenTab } from "@/tabs/navigation/use-open-tab";

const SHOWN = 6;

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
        <NewTabSearch />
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
