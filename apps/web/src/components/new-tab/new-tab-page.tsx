import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { HomeHeader } from "@/components/chat/home/home-header";
import { NewTabBackdrop } from "@/components/new-tab/background/new-tab-backdrop";
import { useNewTabBackground } from "@/components/new-tab/background/new-tab-background";
import { NewTabBackgroundMenu } from "@/components/new-tab/background/new-tab-background-menu";
import { NewTabSearch } from "@/components/new-tab/new-tab-search";

export function NewTabPage() {
  const background = useNewTabBackground();
  return (
    <section
      aria-label="New tab"
      className="flex min-h-0 flex-1 flex-col"
      data-design="new-tab"
    >
      <HomeHeader icon={MagnifyingGlassIcon} title="New tab">
        <NewTabBackgroundMenu hasImage={background !== null} />
      </HomeHeader>
      <div className="relative isolate flex min-h-0 flex-1 items-center justify-center px-4 pb-24">
        {background === null ? null : <NewTabBackdrop src={background} />}
        <div className="w-full max-w-180">
          <NewTabSearch />
        </div>
      </div>
    </section>
  );
}
