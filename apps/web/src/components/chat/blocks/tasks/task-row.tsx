import {
  Disclosure,
  DisclosurePanel,
  DisclosureTrigger,
} from "@avazal/ui/components/disclosure";
import { cn } from "@avazal/ui/lib/utils";
import { CaretRightIcon } from "@phosphor-icons/react";
import type { AppTask } from "@/chat/app-content/app-content";
import { taskPresentation } from "@/chat/app-content/task-presentation";
import { TaskStatus } from "@/components/chat/blocks/tasks/task-status";
import { RichTextView } from "@/components/chat/rich-text";

const TASK_DETAIL = [
  "ml-5.5 flex min-w-0 flex-col gap-1 pt-0.5 pb-2 [overflow-wrap:anywhere]",
  "[&_pre]:max-h-60 [&_pre]:overflow-auto",
  "[&_[data-code-block]]:w-full [&_[data-code-block]]:bg-transparent [&_[data-code-block]]:p-0 [&_[data-code-block]]:shadow-none",
  "[&_[data-code-header]]:hidden [&_[data-code-block]_pre]:p-0 [&_[data-code-block]_code]:block [&_[data-line]]:block [&_[data-line]]:before:hidden [&_[data-code-block]_pre]:text-label [&_[data-code-block]_pre]:leading-5 [&_[data-code-block]_pre_*]:text-ink-faint! [&_[data-code-block]_pre]:text-ink-faint",
].join(" ");

export function TaskRow({ task }: { readonly task: AppTask }) {
  if (task.hideTitle) {
    return (
      <div className="flex min-w-0 flex-col gap-2">
        <RichTextView
          className="text-message leading-5"
          content={task.details ?? { blocks: [] }}
        />
        <RichTextView
          className="text-message leading-5"
          content={task.output ?? { blocks: [] }}
        />
        <RichTextView className="text-xs" content={task.sources} />
      </div>
    );
  }
  const presentation = taskPresentation(task);
  const title = (
    <>
      <TaskStatus status={task.status} />
      <span
        className={cn(
          "min-w-0 flex-1 [overflow-wrap:anywhere]",
          presentation.title !== task.title && "truncate",
          task.status === "complete" && "text-ink-muted",
          task.status === "pending" && "text-ink-subtle"
        )}
      >
        {presentation.title}
      </span>
    </>
  );
  if (
    presentation.details === null &&
    task.output === null &&
    task.sources.blocks.length === 0
  ) {
    return (
      <div className="flex min-h-5.5 items-center gap-2 text-ink text-message">
        {title}
      </div>
    );
  }
  return (
    <Disclosure className="min-w-0" data-task="">
      <DisclosureTrigger
        className="flex min-h-5.5 w-fit max-w-full items-center gap-2 rounded-sm text-left text-ink text-message hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-line-strong"
        title={task.title}
      >
        {title}
        <CaretRightIcon
          aria-hidden="true"
          className="size-3 shrink-0 text-ink-subtle opacity-0 transition-[rotate,opacity] duration-enter ease-out group-hover/disclosure:opacity-100 group-data-[panel-open]/disclosure:rotate-90 group-data-[panel-open]/disclosure:opacity-100 motion-reduce:transition-none"
        />
      </DisclosureTrigger>
      <DisclosurePanel>
        <div className={TASK_DETAIL}>
          {presentation.details === null ? null : (
            <RichTextView
              className="text-ink-faint text-label leading-5"
              content={presentation.details}
            />
          )}
          {task.output === null ? null : (
            <RichTextView
              className="text-ink-faint text-label leading-5"
              content={task.output}
            />
          )}
          <RichTextView
            className="text-ink-faint text-label leading-5"
            content={task.sources}
          />
        </div>
      </DisclosurePanel>
    </Disclosure>
  );
}
