import {
  Disclosure,
  DisclosurePanel,
  DisclosureTrigger,
} from "@avazal/ui/components/disclosure";
import { plural } from "@avazal/ui/lib/text/plural";
import { CaretRightIcon } from "@phosphor-icons/react";
import type { BlockProps } from "@/components/chat/blocks/block-props";
import { TaskRow } from "@/components/chat/blocks/tasks/task-row";
import { TaskStatus } from "@/components/chat/blocks/tasks/task-status";

export function PlanBlock({ block }: BlockProps<"plan">) {
  const status =
    block.tasks.find((task) => task.status === "error")?.status ??
    block.tasks.find((task) => task.status !== "complete")?.status ??
    "complete";
  return (
    <Disclosure className="min-w-0 max-w-170" data-plan="">
      <DisclosureTrigger className="flex min-h-6 w-fit max-w-full items-center gap-1.5 rounded-xs py-0.5 text-left text-ink-faint text-sm leading-5 outline-none hover:text-ink-muted focus-visible:ring-2 focus-visible:ring-line-strong">
        {status === "complete" ? null : <TaskStatus status={status} />}
        <span className="min-w-0 [overflow-wrap:anywhere]">{block.title}</span>
        <span className="shrink-0 text-ink-subtle">
          · {plural(block.tasks.length, "step")}
        </span>
        <CaretRightIcon
          aria-hidden="true"
          className="size-3 shrink-0 text-ink-subtle transition-[rotate,opacity] duration-enter ease-out group-data-[panel-open]/disclosure:rotate-90 motion-reduce:transition-none"
        />
      </DisclosureTrigger>
      <DisclosurePanel>
        <div className="mt-1 ml-1.25 border-hairline border-l py-0.5 pl-3.75">
          {block.tasks.map((task) => (
            <TaskRow key={task.id} task={task} />
          ))}
        </div>
      </DisclosurePanel>
    </Disclosure>
  );
}
