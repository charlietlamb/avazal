import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { recentPlaceKey } from "@/command-menu/recent/recent-place-key";
import { useRecentPlaces } from "@/command-menu/recent/recent-places";
import { HomeHeader } from "@/components/chat/home/home-header";
import { NewTabBackdrop } from "@/components/new-tab/background/new-tab-backdrop";
import { useNewTabBackground } from "@/components/new-tab/background/new-tab-background";
import { NewTabBackgroundMenu } from "@/components/new-tab/background/new-tab-background-menu";
import { NewTabSearch } from "@/components/new-tab/new-tab-search";
import { RecentPlaceCard } from "@/components/new-tab/recent-place-card";
import { useTabView } from "@/components/tabs/tab-view";
import { useOpenTab } from "@/tabs/navigation/use-open-tab";

const SHOWN = 6;

export function NewTabPage() {
  const places = useRecentPlaces().slice(0, SHOWN);
  const viewOf = useTabView();
  const open = useOpenTab();
  const background = useNewTabBackground();
  const now = new Date();
  return (
    <section
      aria-label="New tab"
      className="flex min-h-0 flex-1 flex-col"
      data-design="new-tab"
    >
      <HomeHeader icon={MagnifyingGlassIcon} title="New tab">
        <NewTabBackgroundMenu hasImage={background !== null} />
      </HomeHeader>
      <div className="relative isolate flex min-h-0 flex-1 flex-col">
        {background === null ? null : <NewTabBackdrop src={background} />}
        {/* Sized by the card, not the window: it sits beside split panes. */}
        <div className="@container relative flex min-h-0 flex-1 justify-center overflow-y-auto @2xl:px-6 px-4 @2xl:pt-30 pt-6 pb-12">
          <div className="flex w-full max-w-180 flex-col">
            <NewTabSearch />
            {places.length === 0 ? null : (
              <div className="flex flex-col gap-2.5 pt-10">
                <h2 className="px-2.5 font-medium text-ink-muted text-xs leading-4">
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
      </div>
    </section>
  );
}
