import type {
  SmartLabel,
  ThreadDetail,
  ThreadRow,
} from "@avazal/schema/mail-ai";
import { CaretDownIcon, CaretUpIcon } from "@phosphor-icons/react";
import { LabelChipMenu } from "@/components/mail/label-chip-menu";
import { ReaderHeader } from "@/components/mail/reader-header";
import { StepLink } from "@/components/mail/step-link";
import { TabChipMenu } from "@/components/mail/tab-chip-menu";
import { useMailActions } from "@/mail/mail-actions";
import { threadPosition } from "@/mail/thread-navigation";

export function ReaderBar({
  detail,
  labels,
  threads,
}: {
  readonly detail: ThreadDetail;
  readonly labels: readonly SmartLabel[];
  readonly threads: readonly ThreadRow[];
}) {
  const { labelFailed, overrideFailed } = useMailActions();
  const { index, total, next, previous } = threadPosition(
    threads,
    detail.thread.id
  );
  return (
    <ReaderHeader
      actions={
        <>
          {overrideFailed || labelFailed ? (
            <span className="text-destructive text-xs leading-4">
              Couldn't save that change
            </span>
          ) : null}
          <LabelChipMenu detail={detail} labels={labels} />
          <TabChipMenu detail={detail} />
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
            <span className="pl-1.5 text-ink-faint text-xs tabular-nums leading-4">
              {index} of {total}
            </span>
          ) : null}
        </>
      }
    />
  );
}
