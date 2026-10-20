import type {
  SmartLabel,
  ThreadDetail,
  ThreadRow,
} from "@avazal/schema/mail-ai";
import { Button } from "@avazal/ui/components/button";
import {
  CaretDownIcon,
  CaretUpIcon,
  CheckIcon,
  ShareFatIcon,
} from "@phosphor-icons/react";
import { LabelChipMenu } from "@/components/mail/label-chip-menu";
import { ReadToggleButton } from "@/components/mail/read-toggle-button";
import { ReaderHeader } from "@/components/mail/reader-header";
import { StepLink } from "@/components/mail/step-link";
import { TabChipMenu } from "@/components/mail/tab-chip-menu";
import { threadPosition } from "@/mail/thread-navigation";
import { useRunCommand } from "@/mail/use-run-command";

export function ReaderBar({
  detail,
  labels,
  threads,
}: {
  readonly detail: ThreadDetail;
  readonly labels: readonly SmartLabel[];
  readonly threads: readonly ThreadRow[];
}) {
  const run = useRunCommand();
  const { index, total, next, previous } = threadPosition(
    threads,
    detail.thread.id
  );
  return (
    <ReaderHeader
      actions={
        <>
          <LabelChipMenu detail={detail} labels={labels} />
          <TabChipMenu detail={detail} />
          <ReadToggleButton unread={detail.thread.unread} />
          <Button
            aria-keyshortcuts="F"
            aria-label="Forward"
            onClick={() => run("thread.forward")}
            size="mail-icon"
            variant="ghost"
          >
            <ShareFatIcon />
          </Button>
          <Button
            aria-keyshortcuts="E"
            aria-label="Mark done"
            onClick={() => run("thread.done")}
            size="mail-icon"
            variant="ghost"
          >
            <CheckIcon />
          </Button>
        </>
      }
      start={
        <>
          <StepLink label="Previous thread" target={previous}>
            <CaretUpIcon />
          </StepLink>
          <StepLink label="Next thread" target={index > 0 ? next : null}>
            <CaretDownIcon />
          </StepLink>
          {index > 0 ? (
            <span className="whitespace-nowrap pl-1.5 text-ink-faint text-xs tabular-nums leading-4 max-lg:hidden">
              {index} of {total}
            </span>
          ) : null}
        </>
      }
    />
  );
}
