import { cn } from "@avazal/ui/lib/utils";
import { useRef } from "react";
import { NewTabBackdrop } from "@/components/new-tab/background/new-tab-backdrop";
import { useNewTabBackground } from "@/components/new-tab/background/new-tab-background";
import { NewTabBackgroundMenu } from "@/components/new-tab/background/new-tab-background-menu";
import { NewTabFocus } from "@/components/new-tab/background/new-tab-focus";
import { NewTabGreeting } from "@/components/new-tab/greeting/new-tab-greeting";
import { NewTabSearch } from "@/components/new-tab/new-tab-search";

export function NewTabPage({ tab }: { readonly tab: string }) {
  const background = useNewTabBackground();
  const photo = background !== null;
  const search = useRef<HTMLInputElement>(null);
  return (
    <section
      aria-label="New tab"
      className="relative isolate flex min-h-0 flex-1 items-center justify-center px-4 pb-16"
      data-design="new-tab"
    >
      <NewTabBackdrop background={background} />
      <div className="absolute top-2.5 right-2.5">
        <NewTabBackgroundMenu hasImage={photo} returnFocus={search} />
      </div>
      <div
        className={cn("relative w-full max-w-180", photo && "dark")}
        data-design="new-tab-content"
        data-photo={photo || undefined}
      >
        {photo ? <NewTabFocus /> : null}
        <NewTabSearch input={search}>
          <NewTabGreeting tab={tab} />
        </NewTabSearch>
      </div>
    </section>
  );
}
