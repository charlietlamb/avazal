import { cn } from "@avazal/ui/lib/utils";
import { useRef } from "react";
import { backdropLook } from "@/components/new-tab/background/backdrop-tone";
import { NewTabBackdrop } from "@/components/new-tab/background/new-tab-backdrop";
import { useNewTabBackground } from "@/components/new-tab/background/new-tab-background";
import { NewTabBackgroundMenu } from "@/components/new-tab/background/new-tab-background-menu";
import { NewTabVeil } from "@/components/new-tab/background/new-tab-veil";
import { NewTabGreeting } from "@/components/new-tab/greeting/new-tab-greeting";
import { NewTabSearch } from "@/components/new-tab/new-tab-search";

export function NewTabPage({ tab }: { readonly tab: string }) {
  const background = useNewTabBackground();
  const look = background === null ? null : backdropLook(background.tone);
  const search = useRef<HTMLInputElement>(null);
  return (
    <section
      aria-label="New tab"
      className="relative isolate flex min-h-0 flex-1 items-center justify-center px-4 pb-16"
      data-design="new-tab"
    >
      <NewTabBackdrop background={background} />
      <div className="absolute top-2.5 right-2.5">
        <NewTabBackgroundMenu
          hasImage={background !== null}
          returnFocus={search}
        />
      </div>
      <div
        className={cn("relative w-full max-w-180", look?.scheme)}
        data-design="new-tab-content"
      >
        {look === null ? null : <NewTabVeil strength={look.veil} />}
        <NewTabSearch input={search}>
          <NewTabGreeting tab={tab} />
        </NewTabSearch>
      </div>
    </section>
  );
}
