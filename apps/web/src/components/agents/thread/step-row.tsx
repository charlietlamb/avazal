import type { Step } from "@avazal/schema/agents/runs/transcript";
import {
  Disclosure,
  DisclosurePanel,
  DisclosureTrigger,
} from "@avazal/ui/components/disclosure";
import { cn } from "@avazal/ui/lib/utils";
import { CaretDownIcon } from "@phosphor-icons/react";
import { StepLine } from "@/components/agents/thread/step-line";
import { StepOutput } from "@/components/agents/thread/step-output";

const ROW = "flex min-w-0 items-baseline gap-2 text-xs leading-5";

export function StepRow({ step }: { readonly step: Step }) {
  if (step.detail === null && step.output === "") {
    return (
      <li className={ROW}>
        <StepLine step={step} />
      </li>
    );
  }
  return (
    <li>
      <Disclosure data-step-row="">
        <DisclosureTrigger className={cn(ROW, "w-full rounded-sm text-left")}>
          <StepLine step={step} />
          <CaretDownIcon
            aria-hidden="true"
            className="size-2.5 shrink-0 self-center text-ink-faint opacity-0 transition-[opacity,rotate] duration-reveal ease-out group-hover/disclosure:opacity-100 group-data-panel-open/disclosure:rotate-180 group-data-panel-open/disclosure:opacity-100 motion-reduce:transition-none"
          />
        </DisclosureTrigger>
        <DisclosurePanel>
          <div className="my-1 overflow-hidden rounded-md border border-border-subtle">
            {step.detail === null ? null : <StepOutput text={step.detail} />}
            {step.output === "" ? null : (
              <StepOutput
                className={cn(
                  step.detail !== null && "border-border-subtle border-t"
                )}
                text={step.output}
              />
            )}
          </div>
        </DisclosurePanel>
      </Disclosure>
    </li>
  );
}
