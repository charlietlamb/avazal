import { describeSteps, elapsed } from "@avazal/schema/agents/runs/describe";
import type { StepsPart as Steps } from "@avazal/schema/agents/runs/transcript";
import {
  Disclosure,
  DisclosurePanel,
  DisclosureTrigger,
} from "@avazal/ui/components/disclosure";
import { CaretDownIcon } from "@phosphor-icons/react";
import { useNow } from "@/agents/use-now";
import { LiveStep } from "@/components/agents/thread/live-step";
import { StepList } from "@/components/agents/thread/step-list";

function Heading({ part }: { readonly part: Steps }) {
  const now = useNow();
  const live = part.endedAt === null;
  const time = elapsed(part.startedAt, part.endedAt ?? now);
  return (
    <span className="flex min-w-0 items-center gap-1 text-ink-faint text-xs leading-5 group-hover/disclosure:text-ink-muted">
      <span className="truncate">
        {live ? "Working" : "Worked"} for {time} · {describeSteps(part.steps)}
      </span>
      <CaretDownIcon
        aria-hidden="true"
        className="size-2.5 shrink-0 transition-[rotate] duration-reveal ease-out group-data-panel-open/disclosure:rotate-180 motion-reduce:transition-none"
      />
    </span>
  );
}

export function StepsPart({ part }: { readonly part: Steps }) {
  const running = part.steps.find((step) => step.outcome === "running");
  const finished = part.steps.filter((step) => step.outcome !== "running");
  return (
    <Disclosure className="flex flex-col" data-steps="">
      <DisclosureTrigger className="w-full rounded-sm text-left">
        <Heading part={part} />
      </DisclosureTrigger>
      <DisclosurePanel>
        <StepList steps={finished} />
      </DisclosurePanel>
      {running === undefined ? null : <LiveStep step={running} />}
    </Disclosure>
  );
}
