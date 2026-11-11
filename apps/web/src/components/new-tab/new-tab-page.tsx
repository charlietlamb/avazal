import { CaretRightIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import { recentPlaceKey } from "@/command-menu/recent/recent-place-key";
import { useRecentPlaces } from "@/command-menu/recent/recent-places";
import { NewTabSearch } from "@/components/new-tab/new-tab-search";
import { RecentPlaceCard } from "@/components/new-tab/recent-place-card";
import { useActiveWorkspaceName } from "@/components/shell/account/use-active-workspace-name";
import { useTabView } from "@/components/tabs/tab-view";
import { useOpenTab } from "@/tabs/navigation/use-open-tab";

const SHOWN = 6;

/* The same 44px title row as a conversation, so cards side by side line up. */
function NewTabHeader() {
  const workspace = useActiveWorkspaceName();
  return (
    <header className="flex h-11 shrink-0 items-center gap-2 pr-3 pl-4.5">
      <span className="mr-0.5 flex size-7 shrink-0 items-center justify-center text-icon [&_svg]:size-3.5">
        <MagnifyingGlassIcon />
      </span>
      {workspace === null ? null : (
        <>
          <span className="truncate text-ink-muted text-title tracking-control">
            {workspace}
          </span>
          <CaretRightIcon
            className="size-3 shrink-0 text-ink-subtle"
            weight="bold"
          />
        </>
      )}
      <h1 className="truncate font-semibold text-ink text-title tracking-control">
        New tab
      </h1>
    </header>
  );
}

export function NewTabPage() {
  const places = useRecentPlaces().slice(0, SHOWN);
  const viewOf = useTabView();
  const open = useOpenTab();
  const now = new Date();
  return (
    <section
      aria-label="New tab"
      className="flex min-h-0 flex-1 flex-col"
      data-design="new-tab"
    >
      <NewTabHeader />
      {/* Sized by the card, not the window: it sits beside split panes. */}
      <div className="@container flex min-h-0 flex-1 justify-center overflow-y-auto @2xl:px-6 px-4 @2xl:pt-20 pt-6 pb-12">
        <div className="flex w-full max-w-180 flex-col gap-2.5">
          <NewTabSearch />
          {places.length === 0 ? null : (
            <div className="flex flex-col gap-2.5 pt-6.5">
              <h2 className="px-1 font-medium text-ink-muted text-xs leading-4">
                Jump back in
              </h2>
              <div className="grid @3xl:grid-cols-3 @md:grid-cols-2 grid-cols-1 gap-2.5">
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
      </div>
    </section>
  );
}
