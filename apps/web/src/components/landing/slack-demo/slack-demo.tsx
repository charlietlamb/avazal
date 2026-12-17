import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { useRef } from "react";
import { DemoFrame } from "@/components/landing/demo/demo-frame";
import { YOU } from "@/components/landing/demo/demo-people";
import { DemoPlayback } from "@/components/landing/demo/demo-playback";
import { DemoSourceIcon } from "@/components/landing/demo/demo-source";
import { useDemoLoop } from "@/components/landing/demo/use-demo-loop";
import { SlackDemoChannel } from "@/components/landing/slack-demo/slack-demo-channel";
import { TIMELINE } from "@/components/landing/slack-demo/slack-demo-script";
import { SlackDemoSidebar } from "@/components/landing/slack-demo/slack-demo-sidebar";
import { SlackDemoThread } from "@/components/landing/slack-demo/slack-demo-thread";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";

export function SlackDemo() {
  const frame = useRef<HTMLDivElement>(null);
  const { scene, paused, reduced, toggle } = useDemoLoop(
    frame,
    TIMELINE,
    "triggered"
  );
  return (
    <figure className="mt-14 sm:mt-16">
      <figcaption className="sr-only">
        In Slack, Ines mentions Avazal in #launch. Avazal checks GitHub and
        Linear and posts the result in the thread. Later, a scheduled trigger
        posts a launch update in the channel.
      </figcaption>
      <DemoFrame className="h-160 md:h-128" ref={frame}>
        <div
          className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-popover"
          data-slack-demo={scene}
        >
          <div className="grid h-10 shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-border border-b bg-alpha-4 px-3 sm:gap-5">
            <div className="flex items-center gap-1.5 font-medium text-ink text-xs">
              <DemoSourceIcon kind="slack" size={16} />
              Slack
            </div>
            <div className="mx-auto flex h-6 w-full max-w-96 items-center justify-center gap-1.5 rounded-control border border-border bg-alpha-4 px-2 text-ink-muted text-xs">
              <MagnifyingGlassIcon className="size-3 shrink-0" />
              <span className="truncate">Search Fernhouse</span>
            </div>
            <PersonAvatar person={YOU} size={20} />
          </div>
          <div className="flex min-h-0 flex-1 flex-col md:flex-row">
            <SlackDemoSidebar />
            <SlackDemoChannel reduced={reduced} scene={scene} />
            <SlackDemoThread reduced={reduced} scene={scene} />
          </div>
        </div>
      </DemoFrame>
      <DemoPlayback
        name="Slack"
        paused={paused}
        reduced={reduced}
        toggle={toggle}
      />
    </figure>
  );
}
