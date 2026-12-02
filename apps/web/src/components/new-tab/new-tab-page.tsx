import { Button } from "@avazal/ui/components/buttons/button";
import { useReducedMotion } from "@avazal/ui/hooks/use-reduced-motion";
import { motionTiming } from "@avazal/ui/lib/motion";
import { cn } from "@avazal/ui/lib/utils";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import { useLayoutEffect, useRef, useState } from "react";
import { AgentsIcon } from "@/components/icons/agents-icon";
import { NewTabBackdrop } from "@/components/new-tab/background/new-tab-backdrop";
import { useNewTabBackground } from "@/components/new-tab/background/new-tab-background";
import { NewTabBackgroundMenu } from "@/components/new-tab/background/new-tab-background-menu";
import { NewTabFocus } from "@/components/new-tab/background/new-tab-focus";
import { NewTabGreeting } from "@/components/new-tab/greeting/new-tab-greeting";
import { NewTabRun } from "@/components/new-tab/new-tab-run";
import { NewTabSearch } from "@/components/new-tab/new-tab-search";
import { isBlankTab } from "@/tabs/store/tab-schema";
import { setBlankTabMode, useOpenTabs } from "@/tabs/store/tab-store";

export function NewTabPage({ tab }: { readonly tab: string }) {
  const background = useNewTabBackground();
  const photo = background !== null;
  const search = useRef<HTMLInputElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const motion = useRef(false);
  const [switched, setSwitched] = useState(false);
  const reduced = useReducedMotion();
  const current = useOpenTabs().find((item) => item.id === tab);
  const run =
    current !== undefined && isBlankTab(current) && current.mode === "run";
  const switchMode = (pointer: boolean) => {
    motion.current = pointer && !reduced;
    setSwitched(true);
    setBlankTabMode(tab, run ? undefined : "run");
  };
  useLayoutEffect(() => {
    const node = scene.current;
    if (node === null || !motion.current) {
      return;
    }
    motion.current = false;
    const animation = node.animate(
      [
        {
          opacity: 0.65,
          transform: run ? "translateY(8px)" : "translateY(-8px)",
        },
        { opacity: 1, transform: "translateY(0)" },
      ],
      motionTiming(run ? "enter" : "exit")
    );
    return () => animation.cancel();
  }, [run]);
  return (
    <section
      aria-label={run ? "New run composer" : "New tab"}
      className="relative isolate flex min-h-0 flex-1"
      data-design="new-tab"
    >
      <NewTabBackdrop background={background} />
      <div className="absolute top-2.5 right-2.5 z-10">
        <NewTabBackgroundMenu
          hasImage={photo}
          returnFocus={() =>
            run
              ? (scene.current?.querySelector("textarea") ?? null)
              : search.current
          }
        />
      </div>
      <div
        className={cn(
          "flex min-h-0 min-w-0 flex-1 items-center justify-center px-4 pb-16",
          run &&
            "flex-col justify-start overflow-y-auto [scrollbar-gutter:stable_both-edges] before:block before:h-[max(4rem,calc(50%-3.5rem))] before:shrink-0"
        )}
        data-new-tab-canvas=""
      >
        <div
          className={cn("relative w-full max-w-180 shrink-0", photo && "dark")}
          data-design="new-tab-content"
          data-photo={photo || undefined}
        >
          {photo ? <NewTabFocus /> : null}
          <div className="relative" data-design="new-tab-scene" ref={scene}>
            {run ? (
              <NewTabRun tab={tab} />
            ) : (
              <NewTabSearch input={search}>
                <NewTabGreeting enter={!switched} tab={tab} />
              </NewTabSearch>
            )}
            <div className="absolute inset-x-0 top-full mt-3 flex justify-center peer-data-open:invisible">
              <Button
                className="in-data-photo:bg-panel/80 text-ink"
                onClick={(event) => switchMode(event.detail > 0)}
                size="sm"
                variant="soft"
              >
                {run ? <ArrowLeftIcon /> : <AgentsIcon />}
                {run ? "Back to search" : "New agent run"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
