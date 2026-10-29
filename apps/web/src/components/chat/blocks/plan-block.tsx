import {
  Disclosure,
  DisclosurePanel,
  DisclosureTrigger,
} from "@avazal/ui/components/disclosure";
import { plural } from "@avazal/ui/lib/plural";
import { CaretDownIcon } from "@phosphor-icons/react";
import type { BlockProps } from "@/components/chat/blocks/block-props";
import { TaskRow } from "@/components/chat/blocks/task-row";
import { TaskStatus } from "@/components/chat/blocks/task-status";

export function PlanBlock({ block }: BlockProps<"plan">) {
  const status =
    block.tasks.find((task) => task.status === "error")?.status ??
    block.tasks.find((task) => task.status !== "complete")?.status ??
    "complete";
  return (
    <Disclosure className="min-w-0 max-w-160" data-plan="">
      <DisclosureTrigger className="flex min-h-8.5 w-fit max-w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-ink-body text-message leading-5 hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-line-strong">
        <TaskStatus status={status} />
        <span className="min-w-0 font-medium [overflow-wrap:anywhere]">
          {block.title}
        </span>
        <span className="shrink-0 text-ink-muted text-xs">
          {plural(block.tasks.length, "step")}
        </span>
        <CaretDownIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-ink-muted group-data-[panel-open]/disclosure:rotate-180"
        />
      </DisclosureTrigger>
      <DisclosurePanel>
        <div className="ml-4 border-border-subtle border-l py-1">
          {block.tasks.map((task) => (
            <TaskRow key={task.id} task={task} />
          ))}
        </div>
      </DisclosurePanel>
    </Disclosure>
  );
}
