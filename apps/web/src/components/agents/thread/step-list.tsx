import type { Step } from "@avazal/schema/agents/runs/transcript";
import { StepRow } from "@/components/agents/thread/step-row";

export function StepList({ steps }: { readonly steps: readonly Step[] }) {
  return (
    <ul className="my-1.5 ml-1 flex flex-col gap-1 border-border border-l pl-3">
      {steps.map((step) => (
        <StepRow key={step.id} step={step} />
      ))}
    </ul>
  );
}
