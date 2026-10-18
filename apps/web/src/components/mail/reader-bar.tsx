import type { Thread } from "@avazal/schema/mail";
import { Button } from "@avazal/ui/components/button";
import {
  CaretDownIcon,
  CaretUpIcon,
  CheckIcon,
  ClockIcon,
  DotsThreeIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { CategoryChip } from "@/components/mail/category-chip";
import { ReaderHeader } from "@/components/mail/reader-header";
import { position } from "@/mail/thread-navigation";
import { useRunCommand } from "@/mail/use-run-command";

export function ReaderBar({
  thread,
  threads,
}: {
  readonly thread: Thread;
  readonly threads: readonly Thread[];
}) {
  const run = useRunCommand();
  const { index, total } = position(threads, thread.id);
  return (
    <ReaderHeader
      actions={
        <>
          {thread.category ? <CategoryChip category={thread.category} /> : null}
          <Button aria-label="Delete" disabled size="mail-icon" variant="ghost">
            <TrashIcon />
          </Button>
          <Button
            aria-label="Remind me tomorrow at 9:00"
            onClick={() => run("thread.remind")}
            size="mail-icon"
            variant="ghost"
          >
            <ClockIcon />
          </Button>
          <Button
            aria-label="Mark done"
            onClick={() => run("thread.done")}
            size="mail-icon"
            variant="ghost"
          >
            <CheckIcon />
          </Button>
          <Button
            aria-label="More actions"
            onClick={() => run("menu.toggle")}
            size="mail-icon"
            variant="ghost"
          >
            <DotsThreeIcon weight="bold" />
          </Button>
        </>
      }
      start={
        <>
          <Button
            aria-label="Previous thread"
            onClick={() => run("thread.prev")}
            size="mail-icon"
            variant="ghost"
          >
            <CaretUpIcon />
          </Button>
          <Button
            aria-label="Next thread"
            onClick={() => run("thread.next")}
            size="mail-icon"
            variant="ghost"
          >
            <CaretDownIcon />
          </Button>
          {index > 0 ? (
            <span className="pl-1.5 text-ink-faint text-xs leading-4">
              {index} of {total}
            </span>
          ) : null}
        </>
      }
    />
  );
}
