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
    <Disclosure className="min-w-0 rounded-lg border border-border-subtle">
      <DisclosureTrigger className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-ink-body text-label hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-line-strong">
        <TaskStatus status={status} />
        <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">
          {block.title}
        </span>
        <span className="shrink-0 text-ink-muted text-xs">
          {plural(block.tasks.length, "step")}
        </span>
        <CaretDownIcon
          aria-hidden="true"
          className="size-3.5 shrink-0 text-ink-muted group-data-[panel-open]/disclosure:rotate-180"
        />
      </DisclosureTrigger>
      <DisclosurePanel>
        <div className="border-border-subtle border-t py-1">
          {block.tasks.map((task) => (
            <TaskRow key={task.id} task={task} />
          ))}
        </div>
      </DisclosurePanel>
    </Disclosure>
  );
}
