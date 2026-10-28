import {
  Disclosure,
  DisclosurePanel,
  DisclosureTrigger,
} from "@avazal/ui/components/disclosure";
import { CaretDownIcon } from "@phosphor-icons/react";
import type { AppTask } from "@/chat/app-content/app-content";
import { TaskStatus } from "@/components/chat/blocks/task-status";
import { RichTextView } from "@/components/chat/rich-text";

export function TaskRow({ task }: { readonly task: AppTask }) {
  const title = (
    <>
      <TaskStatus status={task.status} />
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        {task.title}
      </span>
    </>
  );
  if (
    task.details === null &&
    task.output === null &&
    task.sources.blocks.length === 0
  ) {
    return (
      <div className="flex items-start gap-2 px-3 py-2 text-ink-body text-label">
        {title}
      </div>
    );
  }
  return (
    <Disclosure>
      <DisclosureTrigger className="flex w-full items-start gap-2 rounded-sm px-3 py-2 text-left text-ink-body text-label hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-line-strong">
        {title}
        <CaretDownIcon
          aria-hidden="true"
          className="mt-0.5 size-3.5 shrink-0 text-ink-muted group-data-[panel-open]/disclosure:rotate-180"
        />
      </DisclosureTrigger>
      <DisclosurePanel>
        <div className="ml-5 flex min-w-0 flex-col gap-2 border-border-subtle border-l px-3 pt-1 pb-3 [overflow-wrap:anywhere]">
          {task.details === null ? null : (
            <RichTextView className="text-label" content={task.details} />
          )}
          {task.output === null ? null : (
            <RichTextView className="text-label" content={task.output} />
          )}
          <RichTextView className="text-label" content={task.sources} />
        </div>
      </DisclosurePanel>
    </Disclosure>
  );
}
