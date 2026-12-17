import {
  ArrowUpIcon,
  HashIcon,
  LightningIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import { dan } from "@/components/landing/demo/demo-people";
import { SlackDemoAsk } from "@/components/landing/slack-demo/slack-demo-ask";
import { SlackDemoMessage } from "@/components/landing/slack-demo/slack-demo-message";
import { SlackDemoReveal } from "@/components/landing/slack-demo/slack-demo-reveal";
import type { Scene } from "@/components/landing/slack-demo/slack-demo-script";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";

export function SlackDemoChannel({
  scene,
  reduced,
}: {
  readonly scene: Scene;
  readonly reduced: boolean;
}) {
  return (
    <div className="contents min-w-0 flex-1 md:flex md:flex-col">
      <div className="hidden h-11 shrink-0 items-center gap-2 border-border border-b px-4 md:flex">
        <HashIcon className="size-4 text-icon" />
        <span className="font-semibold text-ink text-label">launch</span>
      </div>
      <div className="hidden space-y-4 px-4 pt-4 md:block lg:px-5">
        <div className="flex items-center gap-2 font-medium text-ink-muted text-xs">
          <span className="h-px flex-1 bg-border-subtle" />
          Today
          <span className="h-px flex-1 bg-border-subtle" />
        </div>
        <SlackDemoMessage
          avatar={<PersonAvatar person={dan} size={32} />}
          name={dan.name}
          time="10:39"
        >
          <p>Custom domains are in production. Update is drafted for noon.</p>
        </SlackDemoMessage>
        <div className="rounded-lg bg-alpha-4 px-2 py-2">
          <SlackDemoAsk />
          <div className="mt-2 flex items-center gap-1.5 pl-10.5 font-medium text-ink-muted text-xs">
            {scene === "asked" ? null : (
              <>
                <img alt="" height={14} src="/favicon.svg" width={14} />
                <span>1 reply</span>
                <span>·</span>
              </>
            )}
            <span>View thread</span>
          </div>
        </div>
      </div>
      <SlackDemoReveal
        className="px-3 pt-3 max-md:order-last max-md:border-border max-md:border-t sm:px-4 md:pt-5 lg:px-5"
        reduced={reduced}
        shown={scene === "triggered"}
      >
        <SlackDemoMessage
          avatar={<img alt="" height={32} src="/favicon.svg" width={32} />}
          label="APP"
          name="Avazal"
          time="11:00"
        >
          <div className="mb-0.5 flex items-center gap-1.5 font-medium text-ink-muted text-xs">
            <LightningIcon className="size-3" /> Scheduled trigger · #launch
          </div>
          <p>Launch watch: SSL and redirects are passing.</p>
        </SlackDemoMessage>
      </SlackDemoReveal>
      <div className="mx-4 mt-auto mb-4 hidden rounded-lg border border-border px-3 py-2 text-ink-muted text-label md:block lg:mx-5">
        <p>Message #launch</p>
        <div className="mt-2 flex justify-between text-icon">
          <PlusIcon className="size-4" />
          <ArrowUpIcon className="size-4" />
        </div>
      </div>
    </div>
  );
}
